package model

import "time"

// LangConfig は languages.json の各言語設定を表す。
type LangConfig struct {
	Package    string `json:"package"`
	CheckCmd   string `json:"check_cmd"`
	VersionCmd string `json:"version_cmd"`
	CompileCmd string `json:"compile_cmd"`
	RunCmd     string `json:"run_cmd"`
}

// ProblemData は problems テーブルの1レコードを表す。
type ProblemData struct {
	Name      string
	Title     string
	AuthorID  string
	Score     int
	CreatedAt time.Time
}

// ProblemConfig は通常問題の config.json を表す。
type ProblemConfig struct {
	TimeLimit   float64 `json:"time_limit"`
	MemoryLimit int     `json:"memory_limit"`
	Score       int     `json:"score"`
}

// HeuristicConfigMeta はヒューリスティック問題の config.json を表す。
type HeuristicConfigMeta struct {
	ProblemType    string  `json:"problem_type"`
	ScoreMode      string  `json:"score_mode"`
	RelativeScale  int64   `json:"relative_scale"`
	PartialScoring bool    `json:"partial_scoring"`
	ScorerFile     string  `json:"scorer_file"`
	TimeLimit      float64 `json:"time_limit"`
	MemoryLimit    int     `json:"memory_limit"`
}

// ContestParticipant は順位表の1参加者を表す。
type ContestParticipant struct {
	UserID         string // 内部用 (discord_id)
	PublicID       string // Web公開用 ID
	Handle         string // Web公開用ハンドルネーム
	Score          int
	JoinedAt       time.Time
	LastAC         *time.Time
	JoinedAfterEnd bool
}

// ContestExportTarget はランキング未確定コンテストの抽出結果を表す。
type ContestExportTarget struct {
	ID      string
	EndTime time.Time
}

// ContestACRecord はコンテスト内の問題別 AC / 採点記録を表す。
type ContestACRecord struct {
	ProblemID       string
	Score           int
	RawScore        *float64
	SubmissionCount int
	CaseScores      map[string]float64
	ACTime          time.Time
	IsUpsolve       bool
}

// ContestBasicInfo はレーティング計算対象のコンテスト基本情報を表す。
type ContestBasicInfo struct {
	ID        string
	Title     string
	StartTime time.Time
	EndTime   time.Time
}

// UserProfileRecord は users テーブルの1レコードを表す。
type UserProfileRecord struct {
	DiscordID        string
	PublicID         string
	Handle           string
	AvatarFile       string
	AvatarSourceHash string
	HideAvatar       bool
	Role             string
	Rating           int
	InnerRating      float64
	MaxRating        int
	RatedMatches     int
	RegisteredAt     time.Time
}

// RatingHistoryRecord は rating_history テーブルの取得レコードを表す。
type RatingHistoryRecord struct {
	ContestID         string
	ContestTitle      string
	Rank              int
	ParticipantsCount int
	Score             int
	Performance       int
	OldRating         int
	NewRating         int
	RatedAt           time.Time
}

// UserRatingState はレーティング計算時のユーザー状態を表す。
type UserRatingState struct {
	InnerRating  float64
	Rating       int
	MaxRating    int
	RatedMatches int
}

// RatingHistoryInsert は rating_history テーブルへの登録データを表す。
type RatingHistoryInsert struct {
	ContestID         string
	UserID            string
	Rank              int
	ParticipantsCount int
	Score             int
	Performance       int
	OldRating         int
	NewRating         int
	InnerRating       float64
	RatedAt           time.Time
}

// Submission はジャッジキューへ投入される提出情報を表す。
type Submission struct {
	UserID      string
	Username    string
	ProblemID   string
	Filename    string
	FilePath    string
	DMChannelID string
	SubmittedAt time.Time
	IsTest      bool
	IsUpsolve   bool
	ContestID   string
}

// RunnerMetrics は C 製計測ランナー (discoder-runner) の出力 JSON を表す。
type RunnerMetrics struct {
	Status   string `json:"status"`
	WallUs   int64  `json:"wall_us"`
	CpuUs    int64  `json:"cpu_us"`
	MemKB    int64  `json:"mem_kb"`
	ExitCode int    `json:"exit_code"`
	Signal   int    `json:"signal"`
}

// HeuristicJudgeResult はヒューリスティックジャッジの結果を表す。
type HeuristicJudgeResult struct {
	Valid         bool
	TotalRawScore float64
	CaseScores    map[string]float64
}

// --- Web フロントエンド出力用 DTO ---

type WebProblemMeta struct {
	ID          string  `json:"id"`
	Title       string  `json:"title"`
	Score       int     `json:"score"`
	TimeLimit   float64 `json:"time_limit"`
	MemoryLimit int     `json:"memory_limit"`
}

type WebContestMeta struct {
	ID        string           `json:"id"`
	Title     string           `json:"title"`
	StartTime string           `json:"start_time"`
	EndTime   string           `json:"end_time"`
	Problems  []WebProblemMeta `json:"problems"`
}

type WebSolvedProblem struct {
	Score           int                `json:"score"`
	RawScore        *float64           `json:"raw_score,omitempty"`
	SubmissionCount int                `json:"submission_count,omitempty"`
	CaseScores      map[string]float64 `json:"case_scores,omitempty"`
	ACTime          string             `json:"ac_time"`
	IsUpsolve       bool               `json:"is_upsolve"`
}

type WebRankingEntry struct {
	Rank           int                         `json:"rank"`
	UserID         string                      `json:"user_id"`
	Handle         string                      `json:"handle"`
	Score          int                         `json:"score"`
	LastAC         *string                     `json:"last_ac"`
	JoinedAfterEnd bool                        `json:"joined_after_end,omitempty"`
	Solved         map[string]WebSolvedProblem `json:"solved"`
}

type WebContestRanking struct {
	ContestID       string            `json:"contest_id"`
	ContestType     string            `json:"contest_type"`
	ScoreMode       string            `json:"score_mode,omitempty"`
	UpdatedAt       string            `json:"updated_at"`
	Rankings        []WebRankingEntry `json:"rankings"`
	UpsolveRankings []WebRankingEntry `json:"upsolve_rankings"`
}

type WebUserSummary struct {
	ID           string `json:"id"`
	Handle       string `json:"handle"`
	AvatarURL    string `json:"avatar_url"`
	Role         string `json:"role"`
	Rating       int    `json:"rating"`
	MaxRating    int    `json:"max_rating"`
	Color        string `json:"color"`
	ColorHex     string `json:"color_hex"`
	RatedMatches int    `json:"rated_matches"`
	TotalAC      int    `json:"total_ac"`
	RegisteredAt string `json:"registered_at"`
}

type WebRatingHistoryItem struct {
	ContestID         string `json:"contest_id"`
	ContestTitle      string `json:"contest_title"`
	Rank              int    `json:"rank"`
	ParticipantsCount int    `json:"participants_count"`
	Score             int    `json:"score"`
	Performance       int    `json:"performance"`
	OldRating         int    `json:"old_rating"`
	NewRating         int    `json:"new_rating"`
	Diff              int    `json:"diff"`
	RatedAt           string `json:"rated_at"`
}

type WebUserDetail struct {
	WebUserSummary
	UpdatedAt string                 `json:"updated_at"`
	History   []WebRatingHistoryItem `json:"history"`
}

type WebUsersIndex struct {
	UpdatedAt string           `json:"updated_at"`
	Users     []WebUserSummary `json:"users"`
}

type WebAnnouncement struct {
	ID           string   `json:"id"`
	Tag          string   `json:"tag"`
	Title        string   `json:"title"`
	Body         string   `json:"body"`
	AuthorName   string   `json:"author_name"`
	AuthorAvatar string   `json:"author_avatar"`
	PublishedAt  string   `json:"published_at"`
	EditedAt     *string  `json:"edited_at,omitempty"`
	Images       []string `json:"images,omitempty"`
}

type WebAnnouncementsPayload struct {
	UpdatedAt     string            `json:"updated_at"`
	Announcements []WebAnnouncement `json:"announcements"`
}
