package syncer

import (
	"context"
	"fmt"
	"log"
	"sync"
	"time"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/config"
	"discoder/internal/exporter"
	"discoder/internal/rating"
)

// TaskFunc は時間経過で呼び出されるコールバック関数の型。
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

// Scheduler は定期ジョブ・単発ジョブのライフサイクルを管理する。
type Scheduler struct {
	ctx     context.Context
	cancel  context.CancelFunc
	wg      sync.WaitGroup
	mu      sync.Mutex
	jobs    map[string]*scheduledJob
	session *discordgo.Session
}

func NewScheduler(s *discordgo.Session) *Scheduler {
	ctx, cancel := context.WithCancel(context.Background())
	return &Scheduler{
		ctx:     ctx,
		cancel:  cancel,
		jobs:    make(map[string]*scheduledJob),
		session: s,
	}
}

// AddInterval は一定時間ごとにコールバックを繰り返し実行する。
func (sc *Scheduler) AddInterval(name string, interval time.Duration, runImmediately bool, fn TaskFunc) error {
	if interval <= 0 {
		return fmt.Errorf("interval must be positive: %v", interval)
	}

	job, jobCtx := sc.registerJob(name, JobKindInterval, time.Now().Add(interval))

	sc.wg.Add(1)
	go func() {
		defer sc.wg.Done()
		defer sc.removeJobIfCurrent(name, job)

		if runImmediately {
			sc.safeExecute(name, jobCtx, fn)
			if jobCtx.Err() != nil {
				return
			}
		}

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

// AddOnceAfter は指定時間の経過後に1回だけコールバックを実行する。
func (sc *Scheduler) AddOnceAfter(name string, delay time.Duration, fn TaskFunc) error {
	if delay < 0 {
		return fmt.Errorf("delay must be non-negative: %v", delay)
	}
	return sc.AddOnceAt(name, time.Now().Add(delay), fn)
}

// AddOnceAt は指定した日時に1回だけコールバックを実行する。
func (sc *Scheduler) AddOnceAt(name string, targetTime time.Time, fn TaskFunc) error {
	delay := time.Until(targetTime)
	if delay <= 0 {
		log.Printf("[SCHEDULER] 単発ジョブ '%s' は既に過去時刻 (%s) のため登録をスキップしました。\n",
			name, targetTime.Format("2006/01/02 15:04:05"))
		return nil
	}

	job, jobCtx := sc.registerJob(name, JobKindOnce, targetTime)

	sc.wg.Add(1)
	go func() {
		defer sc.wg.Done()
		defer sc.removeJobIfCurrent(name, job)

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

// Cancel は指定した名前のジョブを個別キャンセルする。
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

// ListJobs は現在登録されているジョブの一覧を返す。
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

// Stop は全ジョブに停止シグナルを送り、実行中の処理完了を待つ。
func (sc *Scheduler) Stop() {
	log.Println("[SCHEDULER] 全ジョブの停止処理を開始します...")
	sc.cancel()
	sc.wg.Wait()
	log.Println("[SCHEDULER] 全ジョブが正常に停止しました。")
}

// RegisterDefaultJobs はシステム標準の常駐ジョブを登録する。
func (sc *Scheduler) RegisterDefaultJobs(
	cfg *config.Config,
	exp *exporter.Exporter,
	ratingSvc *rating.Service,
) {
	if cfg.RankingUpdateEnabled {
		_ = sc.AddInterval("export_rankings", cfg.RankingUpdateInterval, true, func(ctx context.Context, s *discordgo.Session) error {
			if err := exp.ExportAllPublishedRankings(); err != nil {
				log.Printf("[ERROR] [EXPORT] ランキング自動出力エラー: %v\n", err)
			}

			count, err := ratingSvc.CalculatePendingRatings()
			if err != nil {
				return err
			}
			if count == 0 {
				return nil
			}
			if err := ratingSvc.SyncAllUserProfilesFromDiscord(s); err != nil {
				log.Printf("[WARN] [PROFILE] 一部プロフィールの同期に失敗しました: %v\n", err)
			}
			return exp.ExportUsers()
		})
	}

	_ = sc.AddInterval("sync_user_profiles", 6*time.Hour, true, func(ctx context.Context, s *discordgo.Session) error {
		if err := ratingSvc.SyncAllUserProfilesFromDiscord(s); err != nil {
			log.Printf("[WARN] [PROFILE] 定期プロフィール同期エラー: %v\n", err)
		}
		return exp.ExportUsers()
	})

	if cfg.AnnouncementChannelID != "" {
		_ = sc.AddInterval("sync_announcements", 10*time.Minute, true, func(ctx context.Context, s *discordgo.Session) error {
			return exp.SyncAnnouncementsFromDiscord(s)
		})
	}

	_ = sc.AddInterval("contest_problem_unlock", 30*time.Second, true, func(ctx context.Context, s *discordgo.Session) error {
		_, err := exp.PublishStartedContests()
		return err
	})
}

func (sc *Scheduler) registerJob(name string, kind JobKind, nextRun time.Time) (*scheduledJob, context.Context) {
	sc.mu.Lock()
	defer sc.mu.Unlock()

	if old, exists := sc.jobs[name]; exists {
		old.cancel()
	}

	jobCtx, jobCancel := context.WithCancel(sc.ctx)
	job := &scheduledJob{
		name:    name,
		kind:    kind,
		cancel:  jobCancel,
		nextRun: nextRun,
	}
	sc.jobs[name] = job
	return job, jobCtx
}

func (sc *Scheduler) removeJobIfCurrent(name string, job *scheduledJob) {
	job.cancel()
	sc.mu.Lock()
	defer sc.mu.Unlock()

	if current, exists := sc.jobs[name]; exists && current == job {
		delete(sc.jobs, name)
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
