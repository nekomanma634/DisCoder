package exporter

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"time"

	"discoder/internal/fsutil"
	"discoder/internal/model"
)

// ExportContest は指定コンテストの問題・メタデータ・index.json・初回ランキングを Web 公開用へ出力する。
// ExportContest は指定コンテストの問題・メタデータ・index.json・初回ランキングを Web 公開用へ出力する。
func (e *Exporter) ExportContest(contestID string) (int, error) {
	srcContestDir := filepath.Join("contests", contestID)
	if _, err := os.Stat(srcContestDir); os.IsNotExist(err) {
		return 0, fmt.Errorf("エクスポートするコンテストフォルダ `%s` が見つかりません", srcContestDir)
	}

	webContestsRoot := filepath.Join(e.cfg.FrontendPublicDir, "contests")
	dstContestDir := filepath.Join(webContestsRoot, contestID)
	if err := os.MkdirAll(dstContestDir, os.ModePerm); err != nil {
		return 0, err
	}

	// 1. contest.md のコピーとメタデータ取得
	contestTitle := contestID
	srcContestMD := filepath.Join(srcContestDir, "contest.md")
	if _, err := os.Stat(srcContestMD); err == nil {
		_ = fsutil.CopyFile(srcContestMD, filepath.Join(dstContestDir, "contest.md"))
		if meta, err := fsutil.ParseFrontmatter(srcContestMD); err == nil && meta["title"] != "" {
			contestTitle = meta["title"]
		}
	}

	startStr, endStr := "", ""
	var startTime time.Time
	isBeforeStart := false
	if st, et, err := e.store.GetContestTimes(contestID); err == nil {
		startTime = st
		startStr = st.Format(time.RFC3339)
		endStr = et.Format(time.RFC3339)
		isBeforeStart = time.Now().Before(st)
	}

	// 2. problems フォルダの走査とコピー (開始前は出力せず、既存の公開問題も削除する)
	srcProblemsDir := filepath.Join(srcContestDir, "problems")
	dstProblemsDir := filepath.Join(dstContestDir, "problems")
	problemsMeta := make([]model.WebProblemMeta, 0)

	if isBeforeStart {
		_ = os.RemoveAll(dstProblemsDir)
	} else if pEntries, err := os.ReadDir(srcProblemsDir); err == nil {
		for _, pEntry := range pEntries {
			if !pEntry.IsDir() {
				continue
			}

			problemID := pEntry.Name()
			srcProb := filepath.Join(srcProblemsDir, problemID)
			dstProb := filepath.Join(dstProblemsDir, problemID)
			_ = os.MkdirAll(dstProb, os.ModePerm)

			srcStmt := filepath.Join(srcProb, "statement.md")
			srcCfg := filepath.Join(srcProb, "config.json")
			_ = fsutil.CopyFile(srcStmt, filepath.Join(dstProb, "statement.md"))
			_ = fsutil.CopyFile(srcCfg, filepath.Join(dstProb, "config.json"))

			probTitle := problemID
			if pMeta, err := fsutil.ParseFrontmatter(srcStmt); err == nil && pMeta["title"] != "" {
				probTitle = pMeta["title"]
			}

			var cfg model.ProblemConfig
			if cfgBytes, err := os.ReadFile(srcCfg); err == nil {
				_ = json.Unmarshal(cfgBytes, &cfg)
			}
			if cfg.TimeLimit <= 0 {
				cfg.TimeLimit = 2.0
			}
			if cfg.MemoryLimit <= 0 {
				cfg.MemoryLimit = 1024
			}
			if cfg.Score <= 0 {
				cfg.Score = 100
			}

			problemsMeta = append(problemsMeta, model.WebProblemMeta{
				ID:          problemID,
				Title:       probTitle,
				Score:       cfg.Score,
				TimeLimit:   cfg.TimeLimit,
				MemoryLimit: cfg.MemoryLimit,
			})
		}
	}

	// 3. コンテスト個別の meta.json を出力
	contestMeta := model.WebContestMeta{
		ID:        contestID,
		Title:     contestTitle,
		StartTime: startStr,
		EndTime:   endStr,
		Problems:  problemsMeta,
	}
	if err := fsutil.WriteJSONAtomic(filepath.Join(dstContestDir, "meta.json"), contestMeta); err != nil {
		return 0, err
	}

	// 4. public/contests/ 内の全 meta.json を集約して index.json を再生成
	if err := e.RebuildContestsIndex(); err != nil {
		return 0, err
	}

	_ = e.store.SetContestRankingFinalized(contestID, false)
	if err := e.ExportContestRanking(contestID); err != nil {
		log.Printf("[WARN] [EXPORT] 初回ランキング出力に失敗 (%s): %v\n", contestID, err)
	}

	if isBeforeStart {
		e.ScheduleContestUnlock(contestID, startTime)
		log.Printf("[INFO] [SYSTEM] コンテスト %s は開始前のため、概要のみWeb用にエクスポートしました（%s に自動公開）。\n", contestID, startTime.Local().Format(time.RFC3339))
	} else {
		e.CancelContestUnlock(contestID)
		log.Printf("[INFO] [SYSTEM] コンテスト %s (問題数: %d) とメタJSONをWeb用にエクスポートしました。\n", contestID, len(problemsMeta))
	}
	return len(problemsMeta), nil
}

// BuildWebRankingEntries は DB から Web 出力用のランキング配列を生成する。
func (e *Exporter) BuildWebRankingEntries(contestID string, includeUpsolve bool) ([]model.WebRankingEntry, error) {
	participants, err := e.store.GetContestRanking(contestID, includeUpsolve)
	if err != nil {
		return nil, fmt.Errorf("ランキング取得失敗 (%s): %w", contestID, err)
	}

	acMap, err := e.store.GetContestACRecords(contestID, !includeUpsolve)
	if err != nil {
		return nil, fmt.Errorf("AC記録取得失敗 (%s): %w", contestID, err)
	}

	entries := make([]model.WebRankingEntry, 0, len(participants))
	for idx, p := range participants {
		var lastACStr *string
		if p.LastAC != nil {
			formatted := p.LastAC.Local().Format(time.RFC3339)
			lastACStr = &formatted
		}

		solved := make(map[string]model.WebSolvedProblem)
		if userACs, ok := acMap[p.UserID]; ok {
			for probID, rec := range userACs {
				solved[probID] = model.WebSolvedProblem{
					Score:           rec.Score,
					RawScore:        rec.RawScore,
					SubmissionCount: rec.SubmissionCount,
					CaseScores:      rec.CaseScores,
					ACTime:          rec.ACTime.Local().Format(time.RFC3339),
					IsUpsolve:       rec.IsUpsolve,
				}
			}
		}

		entries = append(entries, model.WebRankingEntry{
			Rank:           idx + 1,
			UserID:         p.PublicID,
			Handle:         p.Handle,
			Score:          p.Score,
			LastAC:         lastACStr,
			JoinedAfterEnd: p.JoinedAfterEnd,
			Solved:         solved,
		})
	}
	return entries, nil
}

// ExportContestRanking は指定コンテストの ranking.json を強制書き出しする。
func (e *Exporter) ExportContestRanking(contestID string) error {
	if !e.store.IsContestExists(contestID) {
		return fmt.Errorf("コンテスト %s はDBに存在しません", contestID)
	}
	official, err := e.BuildWebRankingEntries(contestID, false)
	if err != nil {
		return err
	}
	upsolve, err := e.BuildWebRankingEntries(contestID, true)
	if err != nil {
		return err
	}
	return e.writeWebContestRanking(contestID, official, upsolve)
}

// ExportAllPublishedRankings は未確定コンテストを対象に ranking.json を同期・確定する。
func (e *Exporter) ExportAllPublishedRankings() error {
	targets, err := e.store.GetUnfinalizedContests()
	if err != nil {
		return err
	}
	if len(targets) == 0 {
		log.Println("[INFO] [EXPORT] 更新対象の未確定コンテストはありません（終了・確定済みのためスキップ）。")
		return nil
	}

	webContestsRoot := filepath.Join(e.cfg.FrontendPublicDir, "contests")
	now := time.Now()
	updatedCount := 0
	finalizedCount := 0

	for _, c := range targets {
		dstContestDir := filepath.Join(webContestsRoot, c.ID)
		if info, err := os.Stat(dstContestDir); err != nil || !info.IsDir() {
			continue
		}

		officialEntries, err := e.BuildWebRankingEntries(c.ID, false)
		if err != nil {
			log.Printf("[ERROR] [EXPORT] コンテスト %s の本番ランキング生成失敗: %v\n", c.ID, err)
			continue
		}
		upsolveEntries, err := e.BuildWebRankingEntries(c.ID, true)
		if err != nil {
			log.Printf("[ERROR] [EXPORT] コンテスト %s の終了後ランキング生成失敗: %v\n", c.ID, err)
			continue
		}

		if !now.After(c.EndTime) {
			if err := e.writeWebContestRanking(c.ID, officialEntries, upsolveEntries); err != nil {
				log.Printf("[ERROR] [EXPORT] コンテスト %s のランキング出力失敗: %v\n", c.ID, err)
				continue
			}
			updatedCount++
			continue
		}

		cType := e.store.GetContestType(c.ID)
		rankingPath := filepath.Join(dstContestDir, "ranking.json")
		existing, err := readWebContestRanking(rankingPath)

		if err == nil &&
			existing.ContestID == c.ID &&
			existing.ContestType == cType &&
			IsRankingEntriesEqual(existing.Rankings, officialEntries) &&
			IsRankingEntriesEqual(existing.UpsolveRankings, upsolveEntries) {
			if err := e.store.SetContestRankingFinalized(c.ID, true); err != nil {
				log.Printf("[ERROR] [DB] コンテスト %s の確定フラグ更新失敗: %v\n", c.ID, err)
				continue
			}
			log.Printf("[INFO] [EXPORT] 終了済みコンテスト %s のランキングに齟齬なし。確定済みとして次回以降スキップします。\n", c.ID)
			finalizedCount++
			continue
		}

		log.Printf("[INFO] [EXPORT] 終了済みコンテスト %s のランキングに更新を検出。最新データを書き出します。\n", c.ID)
		if err := e.writeWebContestRanking(c.ID, officialEntries, upsolveEntries); err != nil {
			log.Printf("[ERROR] [EXPORT] 終了済みコンテスト %s の最終ランキング出力失敗: %v\n", c.ID, err)
			continue
		}
		updatedCount++

		verified, err := readWebContestRanking(rankingPath)
		if err == nil &&
			verified.ContestID == c.ID &&
			verified.ContestType == cType &&
			IsRankingEntriesEqual(verified.Rankings, officialEntries) &&
			IsRankingEntriesEqual(verified.UpsolveRankings, upsolveEntries) {
			if err := e.store.SetContestRankingFinalized(c.ID, true); err != nil {
				log.Printf("[ERROR] [DB] コンテスト %s の確定フラグ更新失敗: %v\n", c.ID, err)
				continue
			}
			log.Printf("[INFO] [EXPORT] 終了済みコンテスト %s のランキング同期を確認。次回以降スキップします。\n", c.ID)
			finalizedCount++
		}
	}

	log.Printf("[INFO] [EXPORT] ランキング同期完了 (更新: %d件, 終了確定: %d件)\n", updatedCount, finalizedCount)
	return nil
}

func (e *Exporter) writeWebContestRanking(contestID string, official, upsolve []model.WebRankingEntry) error {
	cType := e.store.GetContestType(contestID)
	scoreMode := ""
	if cType == "heuristic" {
		scoreMode = e.store.GetHeuristicContestScoreMode(contestID)
	}

	payload := model.WebContestRanking{
		ContestID:       contestID,
		ContestType:     cType,
		ScoreMode:       scoreMode,
		UpdatedAt:       time.Now().Local().Format(time.RFC3339),
		Rankings:        official,
		UpsolveRankings: upsolve,
	}

	dstContestDir := filepath.Join(e.cfg.FrontendPublicDir, "contests", contestID)
	if err := os.MkdirAll(dstContestDir, os.ModePerm); err != nil {
		return err
	}
	return fsutil.WriteJSONAtomic(filepath.Join(dstContestDir, "ranking.json"), payload)
}

func readWebContestRanking(filePath string) (*model.WebContestRanking, error) {
	data, err := os.ReadFile(filePath)
	if err != nil {
		return nil, err
	}
	var payload model.WebContestRanking
	if err := json.Unmarshal(data, &payload); err != nil {
		return nil, err
	}
	return &payload, nil
}

func isRFC3339Equal(a, b string) bool {
	if a == b {
		return true
	}
	t1, err1 := time.Parse(time.RFC3339, a)
	t2, err2 := time.Parse(time.RFC3339, b)
	return err1 == nil && err2 == nil && t1.Equal(t2)
}

func isFloatPtrEqual(a, b *float64) bool {
	if a == nil && b == nil {
		return true
	}
	if a == nil || b == nil {
		return false
	}
	return *a == *b
}

// IsRankingEntriesEqual は2つのランキング配列に齟齬がないか比較する (updated_at は対象外)。
func IsRankingEntriesEqual(a, b []model.WebRankingEntry) bool {
	if a == nil || b == nil || len(a) != len(b) {
		return false
	}
	for i := range a {
		if a[i].Rank != b[i].Rank ||
			a[i].UserID != b[i].UserID ||
			a[i].Handle != b[i].Handle ||
			a[i].Score != b[i].Score ||
			a[i].JoinedAfterEnd != b[i].JoinedAfterEnd {
			return false
		}
		if (a[i].LastAC == nil) != (b[i].LastAC == nil) {
			return false
		}
		if a[i].LastAC != nil && b[i].LastAC != nil && !isRFC3339Equal(*a[i].LastAC, *b[i].LastAC) {
			return false
		}
		if a[i].Solved == nil || b[i].Solved == nil || len(a[i].Solved) != len(b[i].Solved) {
			return false
		}
		for probID, sa := range a[i].Solved {
			sb, ok := b[i].Solved[probID]
			if !ok ||
				sa.Score != sb.Score ||
				sa.SubmissionCount != sb.SubmissionCount ||
				!isFloatPtrEqual(sa.RawScore, sb.RawScore) ||
				sa.IsUpsolve != sb.IsUpsolve ||
				!isRFC3339Equal(sa.ACTime, sb.ACTime) {
				return false
			}
		}
	}
	return true
}

// RebuildContestsIndex は frontend/public/contests/ 配下の全 meta.json を集約して index.json を再生成する。
func (e *Exporter) RebuildContestsIndex() error {
	webContestsRoot := filepath.Join(e.cfg.FrontendPublicDir, "contests")
	if err := os.MkdirAll(webContestsRoot, os.ModePerm); err != nil {
		return err
	}

	allContests := make([]model.WebContestMeta, 0)
	if rootEntries, err := os.ReadDir(webContestsRoot); err == nil {
		for _, re := range rootEntries {
			if !re.IsDir() {
				continue
			}
			mPath := filepath.Join(webContestsRoot, re.Name(), "meta.json")
			if b, err := os.ReadFile(mPath); err == nil {
				var cm model.WebContestMeta
				if json.Unmarshal(b, &cm) == nil {
					allContests = append(allContests, cm)
				}
			}
		}
	}
	return fsutil.WriteJSONAtomic(filepath.Join(webContestsRoot, "index.json"), allContests)
}

// RemoveContestFromWeb は Web 公開済みのコンテストディレクトリを削除し、index.json を再生成する。
func (e *Exporter) RemoveContestFromWeb(contestID string) error {
	e.CancelContestUnlock(contestID)
	webContestDir := filepath.Join(e.cfg.FrontendPublicDir, "contests", contestID)
	if err := os.RemoveAll(webContestDir); err != nil {
		return err
	}
	return e.RebuildContestsIndex()
}

// RemoveContestProblemFromWeb は Web 公開済みのコンテストから対象問題フォルダを削除し、meta.json / ranking.json を更新する。
func (e *Exporter) RemoveContestProblemFromWeb(contestID, problemID string) error {
	webContestDir := filepath.Join(e.cfg.FrontendPublicDir, "contests", contestID)
	if info, err := os.Stat(webContestDir); err != nil || !info.IsDir() {
		// 未公開コンテストなら何もしない
		return nil
	}
	if err := os.RemoveAll(filepath.Join(webContestDir, "problems", problemID)); err != nil {
		return err
	}
	_, err := e.ExportContest(contestID)
	return err
}

// ScheduleContestUnlock は指定コンテストの開始時刻に1回だけ問題を公開するタイマーをセットする。
// 既に同一コンテストのタイマーがあれば上書きする。
func (e *Exporter) ScheduleContestUnlock(contestID string, startTime time.Time) {
	e.unlockMu.Lock()
	defer e.unlockMu.Unlock()

	if e.unlockTimers == nil {
		e.unlockTimers = make(map[string]*time.Timer)
	}
	if old, ok := e.unlockTimers[contestID]; ok {
		old.Stop()
		delete(e.unlockTimers, contestID)
	}

	// 時計の微小なズレで ExportContest が「まだ開始前」と判定しないよう +1秒 余裕を持たせる
	delay := time.Until(startTime) + time.Second
	if delay < 0 {
		delay = 0
	}

	var timer *time.Timer
	timer = time.AfterFunc(delay, func() {
		e.unlockMu.Lock()
		if cur, ok := e.unlockTimers[contestID]; ok && cur == timer {
			delete(e.unlockTimers, contestID)
		}
		e.unlockMu.Unlock()

		if _, err := e.ExportContest(contestID); err != nil {
			log.Printf("[ERROR] [EXPORT] コンテスト %s の自動問題公開に失敗: %v\n", contestID, err)
			return
		}
		log.Printf("[INFO] [EXPORT] タイマー発火によりコンテスト %s の問題を公開しました。\n", contestID)
	})
	e.unlockTimers[contestID] = timer
	log.Printf("[INFO] [EXPORT] コンテスト %s の問題公開タイマーをセットしました (発火予定: %s)\n", contestID, startTime.Local().Format(time.RFC3339))
}

// CancelContestUnlock は指定コンテストの未発火タイマーを解除する。
func (e *Exporter) CancelContestUnlock(contestID string) {
	e.unlockMu.Lock()
	defer e.unlockMu.Unlock()

	if old, ok := e.unlockTimers[contestID]; ok {
		old.Stop()
		delete(e.unlockTimers, contestID)
	}
}

// StopAllUnlockTimers は Bot 終了時にすべての未発火タイマーを停止する。
func (e *Exporter) StopAllUnlockTimers() {
	e.unlockMu.Lock()
	defer e.unlockMu.Unlock()

	for id, t := range e.unlockTimers {
		t.Stop()
		delete(e.unlockTimers, id)
	}
}

// InitContestUnlockTimers は起動時に公開済みコンテストを走査し、
// 開始前のものへタイマーを再登録する。停止中に開始時刻を過ぎていたものは即時公開する。
func (e *Exporter) InitContestUnlockTimers() error {
	webContestsRoot := filepath.Join(e.cfg.FrontendPublicDir, "contests")
	entries, err := os.ReadDir(webContestsRoot)
	if err != nil {
		if os.IsNotExist(err) {
			return nil
		}
		return err
	}

	now := time.Now()
	for _, entry := range entries {
		if !entry.IsDir() {
			continue
		}
		contestID := entry.Name()
		metaPath := filepath.Join(webContestsRoot, contestID, "meta.json")
		raw, err := os.ReadFile(metaPath)
		if err != nil {
			continue
		}

		var meta model.WebContestMeta
		if err := json.Unmarshal(raw, &meta); err != nil {
			continue
		}
		if len(meta.Problems) > 0 {
			continue
		}

		startTime, err := time.Parse(time.RFC3339, meta.StartTime)
		if err != nil {
			continue
		}

		if now.Before(startTime) {
			e.ScheduleContestUnlock(contestID, startTime)
			continue
		}

		// Bot 停止中に開始時刻を過ぎていた場合は起動時に即時公開
		srcProblemsDir := filepath.Join("contests", contestID, "problems")
		if srcEntries, err := os.ReadDir(srcProblemsDir); err == nil && len(srcEntries) > 0 {
			if _, err := e.ExportContest(contestID); err != nil {
				log.Printf("[ERROR] [EXPORT] 開始済みコンテスト %s の問題公開に失敗: %v\n", contestID, err)
			}
		}
	}
	return nil
}
