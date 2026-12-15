package judge

import (
	"fmt"
	"log"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/config"
	"discoder/internal/model"
	"discoder/internal/store"
)

// Engine はジャッジキュー・ワーカープール・サンドボックスを管理する。
type Engine struct {
	cfg       *config.Config
	store     *store.Store
	queue     chan model.Submission
	wg        sync.WaitGroup
	closeOnce sync.Once
}

func NewEngine(cfg *config.Config, st *store.Store) *Engine {
	return &Engine{
		cfg:   cfg,
		store: st,
		queue: make(chan model.Submission, 1000),
	}
}

// Start はサンドボックスを準備し、指定ワーカー数でジャッジワーカーを起動する。
func (e *Engine) Start(dg *discordgo.Session) {
	e.EnsureSandbox()

	for i := 1; i <= e.cfg.WorkerCount; i++ {
		e.wg.Add(1)
		go e.worker(dg, i)
	}
	log.Printf("[INFO] ジャッジシステムをワーカー数 %d で起動しました。\n", e.cfg.WorkerCount)
}

// Enqueue は提出をジャッジキューへ投入する。
func (e *Engine) Enqueue(sub model.Submission) {
	e.queue <- sub
}

// Stop はキューを閉じ、実行中のジャッジ処理が完了するまで待機する。
func (e *Engine) Stop() {
	e.closeOnce.Do(func() {
		close(e.queue)
	})
	e.wg.Wait()
}

func (e *Engine) worker(s *discordgo.Session, workerID int) {
	defer e.wg.Done()

	for sub := range e.queue {
		log.Printf("[JUDGE] [Worker %d] %s さんの提出 (問題: %s) を処理開始...\n", workerID, sub.Username, sub.ProblemID)

		result, details, hRes := e.runJudge(sub)
		duration := time.Since(sub.SubmittedAt).Round(time.Millisecond)
		log.Printf("[JUDGE] [FINISHED] User: %s, Problem: %s, Result: %s, TotalElapsed: %v\n", sub.Username, sub.ProblemID, result, duration)

		msg := e.buildResultMessage(sub, result, details, hRes, duration)
		_, _ = s.ChannelMessageSend(sub.DMChannelID, msg)
	}
}

func (e *Engine) runJudge(sub model.Submission) (string, string, *model.HeuristicJudgeResult) {
	problemDir := filepath.Join("problems", sub.ProblemID)
	if sub.ContestID != "" {
		problemDir = filepath.Join("contests", sub.ContestID, "problems", sub.ProblemID)
	}

	hCfg := store.LoadProblemHeuristicConfig(sub.ContestID, sub.ProblemID)
	if hCfg.ProblemType == "heuristic" {
		return e.runHeuristicJudge(sub, problemDir, hCfg)
	}
	return e.runAlgorithmJudge(sub, problemDir)
}

func (e *Engine) buildResultMessage(
	sub model.Submission,
	result string,
	details string,
	hRes *model.HeuristicJudgeResult,
	duration time.Duration,
) string {
	prefix := ""
	if sub.IsTest {
		prefix = "🔧 **[ADMIN TEST RESULT]**\n"
	}

	resultMsg := fmt.Sprintf("%s✅ ジャッジ完了\n問題: `%s`\n結果: **%s**\nジャッジ所要時間: %v", prefix, sub.ProblemID, result, duration)

	if sub.ContestID != "" && !sub.IsTest {
		if hRes != nil {
			if hRes.Valid {
				bestUpdated, prevBest, err := e.store.RecordHeuristicSubmission(
					sub.UserID, sub.ProblemID, sub.ContestID,
					hRes.TotalRawScore, hRes.CaseScores, sub.IsUpsolve, sub.SubmittedAt,
				)
				if err != nil {
					log.Printf("[ERROR] [DB] ヒューリスティックスコア記録失敗: %v\n", err)
				} else if sub.IsUpsolve {
					resultMsg += fmt.Sprintf("\n\n📚 **終了後提出 (Upsolve) を記録しました！** 合計スコア: **`%.0f`**\n（※本番順位・ユーザーレーティングには影響しません）", hRes.TotalRawScore)
				} else if bestUpdated {
					if prevBest > 0 {
						resultMsg += fmt.Sprintf("\n\n🎉 **自己ベスト更新！** `%.0f` → **`%.0f`** (`+%.0f`)", prevBest, hRes.TotalRawScore, hRes.TotalRawScore-prevBest)
					} else {
						resultMsg += fmt.Sprintf("\n\n🎉 **初回スコア記録！** 合計スコア: **`%.0f`**", hRes.TotalRawScore)
					}
				} else {
					resultMsg += fmt.Sprintf("\n\nℹ️ 有効提出として記録されました（今回のスコア: `%.0f` / 自己ベスト: `%.0f`）", hRes.TotalRawScore, prevBest)
				}
			}
		} else if strings.HasPrefix(result, "AC") {
			isFirst, addedScore, err := e.store.AddScoreIfFirstAC(sub.UserID, sub.ProblemID, sub.ContestID, sub.IsUpsolve, sub.SubmittedAt)
			if err != nil {
				log.Printf("[ERROR] [DB] スコア加算失敗: %v\n", err)
			} else if isFirst {
				if sub.IsUpsolve {
					resultMsg += fmt.Sprintf("\n\n📚 **終了後 初AC (Upsolve)！** 終了後ランキングに **+%d点** 記録されました。\n（※本番順位およびユーザーレーティングには影響しません）", addedScore)
				} else {
					resultMsg += fmt.Sprintf("\n\n🎉 **初AC！** コンテストスコアに **+%d点** 加算されました！", addedScore)
				}
			} else {
				resultMsg += "\n\nℹ️ (この問題はすでにAC済みのため、スコア加算はありません)"
			}
		}
	}

	if details != "" {
		resultMsg += "\n\n" + details
	}
	return resultMsg
}
