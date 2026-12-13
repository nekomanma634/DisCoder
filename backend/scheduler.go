package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/bwmarrin/discordgo"
)

// TaskFunc は時間経過で呼び出されるコールバック関数の型
type TaskFunc func(ctx context.Context, s *discordgo.Session) error

type JobKind string

const (
	JobKindInterval JobKind = "interval"
	JobKindOnce     JobKind = "once"
)

type JobInfo struct {
	Name    string
	Kind    JobKind
	NextRun time.Time
	LastRun time.Time
}

type scheduledJob struct {
	name    string
	kind    JobKind
	cancel  context.CancelFunc
	nextRun time.Time
	lastRun time.Time
}

type Scheduler struct {
	ctx     context.Context
	cancel  context.CancelFunc
	wg      sync.WaitGroup
	mu      sync.Mutex
	jobs    map[string]*scheduledJob
	session *discordgo.Session
}

var appScheduler *Scheduler

// NewScheduler はスケジューラのインスタンスを生成する
func NewScheduler(s *discordgo.Session) *Scheduler {
	ctx, cancel := context.WithCancel(context.Background())
	return &Scheduler{
		ctx:     ctx,
		cancel:  cancel,
		jobs:    make(map[string]*scheduledJob),
		session: s,
	}
}

// AddInterval は一定時間ごとにコールバックを繰り返し実行する
// runImmediately が true の場合、登録直後に1回実行してからインターバル待機に入る
func (sc *Scheduler) AddInterval(name string, interval time.Duration, runImmediately bool, fn TaskFunc) error {
	if interval <= 0 {
		return fmt.Errorf("interval must be positive: %v", interval)
	}

	jobCtx, jobCancel := sc.registerJob(name, JobKindInterval, time.Now().Add(interval))

	sc.wg.Add(1)
	go func() {
		defer sc.wg.Done()
		defer sc.removeJobIfCurrent(name, jobCancel)

		if runImmediately {
			sc.safeExecute(name, jobCtx, fn)
			if jobCtx.Err() != nil {
				return
			}
		}

		// 前回の処理が終わってから次のインターバルを待つ（重複実行を防止）
		timer := time.NewTimer(interval)
		defer timer.Stop()

		for {
			sc.updateNextRun(name, time.Now().Add(interval))

			select {
			case <-jobCtx.Done():
				log.Printf("[SCHEDULER] 定期ジョブ '%s' を停止しました。\n", name)
				return
			case <-timer.C:
				sc.safeExecute(name, jobCtx, fn)
				if jobCtx.Err() != nil {
					return
				}
				timer.Reset(interval)
			}
		}
	}()

	log.Printf("[SCHEDULER] 定期ジョブ '%s' を登録しました (間隔: %v)\n", name, interval)
	return nil
}

// AddOnceAfter は指定時間の経過後に1回だけコールバックを実行する
func (sc *Scheduler) AddOnceAfter(name string, delay time.Duration, fn TaskFunc) error {
	if delay < 0 {
		return fmt.Errorf("delay must be non-negative: %v", delay)
	}
	return sc.AddOnceAt(name, time.Now().Add(delay), fn)
}

// AddOnceAt は指定した日時に1回だけコールバックを実行する
func (sc *Scheduler) AddOnceAt(name string, targetTime time.Time, fn TaskFunc) error {
	delay := time.Until(targetTime)
	if delay <= 0 {
		log.Printf("[SCHEDULER] 単発ジョブ '%s' は既に過去時刻 (%s) のため登録をスキップしました。\n",
			name, targetTime.Format("2006/01/02 15:04:05"))
		return nil
	}

	jobCtx, jobCancel := sc.registerJob(name, JobKindOnce, targetTime)

	sc.wg.Add(1)
	go func() {
		defer sc.wg.Done()
		defer sc.removeJobIfCurrent(name, jobCancel)

		timer := time.NewTimer(delay)
		defer timer.Stop()

		select {
		case <-jobCtx.Done():
			log.Printf("[SCHEDULER] 単発ジョブ '%s' がキャンセルされました。\n", name)
			return
		case <-timer.C:
			sc.safeExecute(name, jobCtx, fn)
		}
	}()

	log.Printf("[SCHEDULER] 単発ジョブ '%s' を登録しました (実行予定: %s)\n",
		name, targetTime.Format("2006/01/02 15:04:05"))
	return nil
}

// Cancel は指定した名前のジョブを個別キャンセルする
func (sc *Scheduler) Cancel(name string) bool {
	sc.mu.Lock()
	job, exists := sc.jobs[name]
	if exists {
		delete(sc.jobs, name)
	}
	sc.mu.Unlock()

	if exists {
		job.cancel()
		return true
	}
	return false
}

// ListJobs は現在登録されているジョブの一覧を返す
func (sc *Scheduler) ListJobs() []JobInfo {
	sc.mu.Lock()
	defer sc.mu.Unlock()

	list := make([]JobInfo, 0, len(sc.jobs))
	for _, job := range sc.jobs {
		list = append(list, JobInfo{
			Name:    job.name,
			Kind:    job.kind,
			NextRun: job.nextRun,
			LastRun: job.lastRun,
		})
	}
	return list
}

// Stop は全ジョブに停止シグナルを送り、実行中の処理完了を待つ
func (sc *Scheduler) Stop() {
	log.Println("[SCHEDULER] 全ジョブの停止処理を開始します...")
	sc.cancel()
	sc.wg.Wait()
	log.Println("[SCHEDULER] 全ジョブが正常に停止しました。")
}

// --- 内部ヘルパー ---

func (sc *Scheduler) registerJob(name string, kind JobKind, nextRun time.Time) (context.Context, context.CancelFunc) {
	sc.mu.Lock()
	defer sc.mu.Unlock()

	// 同名ジョブが既に存在する場合は古い方をキャンセルして上書きする
	if old, exists := sc.jobs[name]; exists {
		old.cancel()
	}

	jobCtx, jobCancel := context.WithCancel(sc.ctx)
	sc.jobs[name] = &scheduledJob{
		name:    name,
		kind:    kind,
		cancel:  jobCancel,
		nextRun: nextRun,
	}
	return jobCtx, jobCancel
}

func (sc *Scheduler) removeJobIfCurrent(name string, cancel context.CancelFunc) {
	cancel()
	sc.mu.Lock()
	defer sc.mu.Unlock()
	// 上書きされた別ジョブを誤って消さないよう、キャンセル済みコンテキストのみ掃除する
	if current, exists := sc.jobs[name]; exists {
		// 自身の終了タイミングであればマップから削除
		if current.kind == JobKindOnce {
			delete(sc.jobs, name)
		}
	}
}

func (sc *Scheduler) updateNextRun(name string, t time.Time) {
	sc.mu.Lock()
	defer sc.mu.Unlock()
	if job, exists := sc.jobs[name]; exists {
		job.nextRun = t
	}
}

func (sc *Scheduler) updateLastRun(name string, t time.Time) {
	sc.mu.Lock()
	defer sc.mu.Unlock()
	if job, exists := sc.jobs[name]; exists {
		job.lastRun = t
	}
}

func (sc *Scheduler) safeExecute(name string, ctx context.Context, fn TaskFunc) {
	defer func() {
		if r := recover(); r != nil {
			log.Printf("[ERROR] [SCHEDULER] ジョブ '%s' でパニックが発生しました: %v\n", name, r)
		}
	}()

	start := time.Now()
	sc.updateLastRun(name, start)

	if err := fn(ctx, sc.session); err != nil {
		log.Printf("[ERROR] [SCHEDULER] ジョブ '%s' がエラーを返しました (所要: %v): %v\n",
			name, time.Since(start), err)
		return
	}

	log.Printf("[INFO] [SCHEDULER] ジョブ '%s' が完了しました (所要: %v)\n",
		name, time.Since(start))
}

// =========================================================================
// ここにシステム起動時から常駐させたいコールバックを登録する
// =========================================================================

func parseRankingUpdateInterval() (time.Duration, bool) {
	raw := strings.TrimSpace(os.Getenv("RANKING_UPDATE_INTERVAL"))
	if raw == "" {
		return 10 * time.Minute, true // 未設定時のデフォルト: 10分
	}
	if raw == "0" || strings.EqualFold(raw, "off") || strings.EqualFold(raw, "false") {
		return 0, false
	}

	// Go標準の Duration 形式 ("30s", "10m", "1h" 等) を優先してパース
	if d, err := time.ParseDuration(raw); err == nil && d > 0 {
		return d, true
	}

	// 数字のみが書かれていた場合は「分」として解釈
	if mins, err := strconv.Atoi(raw); err == nil && mins > 0 {
		return time.Duration(mins) * time.Minute, true
	}

	log.Printf("[WARN] [SCHEDULER] RANKING_UPDATE_INTERVAL の値 '%s' が不正です。デフォルトの 10m を使用します。\n", raw)
	return 10 * time.Minute, true
}

func initScheduler(dg *discordgo.Session) {
	appScheduler = NewScheduler(dg)

	if interval, enabled := parseRankingUpdateInterval(); enabled {
		_ = appScheduler.AddInterval("export_rankings", interval, true, func(ctx context.Context, s *discordgo.Session) error {
			if err := exportAllPublishedRankingsToWeb(); err != nil {
				log.Printf("[ERROR] [EXPORT] ランキング自動出力エラー: %v\n", err)
			}

			// コンテスト終了時に未確定分だけ1回レーティングを差分確定・出力する
			return syncPendingRatingsAndExportUsers(s)
		})
	}

	// 起動時に未出力ならユーザーJSONを初期化し、以降は6時間ごとにDiscordアイコン・表示名を最新化
	_ = appScheduler.AddInterval("sync_user_profiles", 6*time.Hour, true, func(ctx context.Context, s *discordgo.Session) error {
		if err := syncAllUserProfilesFromDiscord(s); err != nil {
			log.Printf("[WARN] [PROFILE] 定期プロフィール同期エラー: %v\n", err)
		}
		return exportUsersToWeb()
	})

	if getAnnouncementChannelID() != "" {
		_ = appScheduler.AddInterval("sync_announcements", 10*time.Minute, true, func(ctx context.Context, s *discordgo.Session) error {
			return syncAnnouncementsFromDiscord(s)
		})
	}
}
