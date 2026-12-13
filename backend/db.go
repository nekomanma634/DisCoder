package main

import (
	"database/sql"
	"log"
	"time"

	_ "github.com/glebarez/go-sqlite"
)

var db *sql.DB

// データベースとテーブルの初期化
func initDB() {
	var err error
	db, err = sql.Open("sqlite", "./discoder.db")
	if err != nil {
		log.Fatal("データベースの接続に失敗しました:", err)
	}

	// ユーザーテーブルの作成
	// roleは 'admin', 'staff', 'user' のいずれか
	createTableSQL := `CREATE TABLE IF NOT EXISTS users (
		discord_id TEXT PRIMARY KEY,
		username TEXT NOT NULL,
		role TEXT NOT NULL,
		registered_at DATETIME NOT NULL
	);`

	if _, err := db.Exec(createTableSQL); err != nil {
		log.Fatal("ユーザーテーブルの作成に失敗しました:", err)
	}

	createProblemsTableSQL := `CREATE TABLE IF NOT EXISTS problems (
		name TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		author_id TEXT NOT NULL,
		score INTEGER DEFAULT 100,
		created_at DATETIME NOT NULL
	);`
	if _, err := db.Exec(createProblemsTableSQL); err != nil {
		log.Fatal("問題テーブルの作成に失敗しました:", err)
	}

	createContestsTableSQL := `CREATE TABLE IF NOT EXISTS contests (
		id TEXT PRIMARY KEY,
		title TEXT NOT NULL,
		start_time DATETIME NOT NULL,
		end_time DATETIME NOT NULL,
		ranking_finalized INTEGER NOT NULL DEFAULT 0,
		created_at DATETIME NOT NULL
	);`
	if _, err := db.Exec(createContestsTableSQL); err != nil {
		log.Fatal("コンテストテーブルの作成に失敗しました:", err)
	}

	// 既存の discoder.db に ranking_finalized カラムが無い場合のみ追加する
	if err := ensureContestRankingFinalizedColumn(); err != nil {
		log.Fatal("contestsテーブルのマイグレーションに失敗しました:", err)
	}

	createContestParticipantsTableSQL := `CREATE TABLE IF NOT EXISTS contest_participants (
		contest_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		score INTEGER DEFAULT 0,
		joined_at DATETIME NOT NULL,
		PRIMARY KEY (contest_id, user_id)
	);`

	if _, err := db.Exec(createContestParticipantsTableSQL); err != nil {
		log.Fatal("コンテスト参加者テーブルの作成に失敗しました:", err)
	}

	createACRecordsTableSQL := `CREATE TABLE IF NOT EXISTS ac_records (
		user_id TEXT,
		problem_id TEXT,
		contest_id TEXT,
		ac_time DATETIME,
		PRIMARY KEY (user_id, problem_id, contest_id)
	);`
	if _, err := db.Exec(createACRecordsTableSQL); err != nil {
		log.Fatal("AC記録テーブルの作成に失敗しました:", err)
	}

	createRatingHistoryTableSQL := `CREATE TABLE IF NOT EXISTS rating_history (
		contest_id TEXT NOT NULL,
		user_id TEXT NOT NULL,
		rank INTEGER NOT NULL,
		participants_count INTEGER NOT NULL,
		score INTEGER NOT NULL,
		performance INTEGER NOT NULL,
		old_rating INTEGER NOT NULL,
		new_rating INTEGER NOT NULL,
		inner_rating REAL NOT NULL,
		rated_at DATETIME NOT NULL,
		PRIMARY KEY (contest_id, user_id)
	);`
	if _, err := db.Exec(createRatingHistoryTableSQL); err != nil {
		log.Fatal("レーティング履歴テーブルの作成に失敗しました:", err)
	}

	if err := ensureRatingColumns(); err != nil {
		initHeuristicDB()
		log.Fatal("レーティング用カラムのマイグレーションに失敗しました:", err)
	}

	log.Println("データベース (SQLite) の初期化が完了しました。")
}

// ユーザーの登録
func registerUserToDB(discordID, username, role string) error {
	insertSQL := `INSERT INTO users (discord_id, username, role, registered_at) VALUES (?, ?, ?, ?)`
	_, err := db.Exec(insertSQL, discordID, username, role, time.Now())
	return err
}

// ユーザーの取得（登録されているか確認）
// 戻り値: (role, isRegistered, error)
func getUserRole(discordID string) (string, bool, error) {
	var role string
	err := db.QueryRow("SELECT role FROM users WHERE discord_id = ?", discordID).Scan(&role)
	if err != nil {
		if err == sql.ErrNoRows {
			return "", false, nil // 登録されていない
		}
		return "", false, err // その他のエラー
	}
	return role, true, nil
}

func updateUserRole(discordID, newRole string) error {
	_, err := db.Exec("UPDATE users SET role = ? WHERE discord_id = ?", newRole, discordID)
	return err
}

// 問題の登録
func registerProblemToDB(name, title, authorID string, score int) error {
	insertSQL := `INSERT INTO problems (name, title, author_id, score, created_at) VALUES (?, ?, ?, ?, ?)`
	_, err := db.Exec(insertSQL, name, title, authorID, score, time.Now())
	return err
}

// 問題が存在するかチェック
func isProblemExists(name string) bool {
	var dummy string
	err := db.QueryRow("SELECT name FROM problems WHERE name = ?", name).Scan(&dummy)
	return err == nil
}

// 取得する問題データを格納する構造体
type ProblemData struct {
	Name      string
	Title     string
	AuthorID  string
	Score     int
	CreatedAt time.Time
}

// 登録されている全問題を取得する
func getProblemList() ([]ProblemData, error) {
	rows, err := db.Query("SELECT name, title, author_id, score, created_at FROM problems ORDER BY created_at DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var problems []ProblemData
	for rows.Next() {
		var p ProblemData
		if err := rows.Scan(&p.Name, &p.Title, &p.AuthorID, &p.Score, &p.CreatedAt); err != nil {
			return nil, err
		}
		problems = append(problems, p)
	}
	return problems, nil
}

func registerContestToDB(id, title string, startTime, endTime time.Time) error {
	insertSQL := `INSERT INTO contests (id, title, start_time, end_time, created_at) VALUES (?, ?, ?, ?, ?)`
	_, err := db.Exec(insertSQL, id, title, startTime, endTime, time.Now())
	return err
}

func isContestExists(id string) bool {
	var dummy string
	err := db.QueryRow("SELECT id FROM contests WHERE id = ?", id).Scan(&dummy)
	return err == nil
}

func getContestTimes(contestID string) (time.Time, time.Time, error) {
	var startTime, endTime time.Time
	err := db.QueryRow("SELECT start_time, end_time FROM contests WHERE id = ?", contestID).Scan(&startTime, &endTime)
	return startTime, endTime, err
}

// コンテスト参加の登録 (joinedAfterEnd=true は終了後のUpsolve参加)
func joinContestDB(contestID, userID string, joinedAfterEnd bool) error {
	flag := 0
	if joinedAfterEnd {
		flag = 1
	}
	insertSQL := `INSERT INTO contest_participants (contest_id, user_id, score, upsolve_score, joined_after_end, joined_at) VALUES (?, ?, 0, 0, ?, ?)`
	_, err := db.Exec(insertSQL, contestID, userID, flag, time.Now())
	return err
}

// 既に参加しているかチェック
func isUserJoinedContest(contestID, userID string) bool {
	var dummy string
	err := db.QueryRow("SELECT user_id FROM contest_participants WHERE contest_id = ? AND user_id = ?", contestID, userID).Scan(&dummy)
	return err == nil
}

// ランキング取得用の構造体
type ContestParticipant struct {
	UserID         string
	Username       string
	Score          int
	JoinedAt       time.Time
	LastAC         *time.Time
	JoinedAfterEnd bool
}

// SQLiteの日時文字列を安全に time.Time へパースする共通ヘルパー
func parseSQLiteTime(raw string) (time.Time, bool) {
	layouts := []string{
		time.RFC3339Nano,
		time.RFC3339,
		"2006-01-02 15:04:05.999999999-07:00",
		"2006-01-02 15:04:05-07:00",
		"2006-01-02 15:04:05.999999999",
		"2006-01-02 15:04:05",
	}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, raw); err == nil {
			return t, true
		}
	}
	return time.Time{}, false
}

// コンテストのランキングを取得する
// includeUpsolve=false: コンテスト時間内（本番）のみの順位表
// includeUpsolve=true : 終了後のUpsolve提出・終了後参加者も含めた順位表
func getContestRankingDB(contestID string, includeUpsolve bool) ([]ContestParticipant, error) {
	if getContestType(contestID) == "heuristic" {
		agg, err := computeHeuristicStandings(contestID, includeUpsolve)
		if err != nil {
			return nil, err
		}
		return agg.participants, nil
	}
	var query string
	if !includeUpsolve {
		query = `
			SELECT 
				cp.user_id,
				u.username, 
				cp.score, 
				cp.joined_at,
				MAX(ar.ac_time) as last_ac,
				cp.joined_after_end
			FROM contest_participants cp
			JOIN users u ON cp.user_id = u.discord_id
			LEFT JOIN ac_records ar
				ON cp.contest_id = ar.contest_id
				AND cp.user_id = ar.user_id
				AND ar.is_upsolve = 0
			WHERE cp.contest_id = ? AND cp.joined_after_end = 0
			GROUP BY cp.user_id, u.username, cp.score, cp.joined_at, cp.joined_after_end
			ORDER BY 
				cp.score DESC, 
				CASE WHEN MAX(ar.ac_time) IS NULL THEN 1 ELSE 0 END ASC,
				MAX(ar.ac_time) ASC, 
				cp.joined_at ASC
		`
	} else {
		query = `
			SELECT 
				cp.user_id,
				u.username, 
				(cp.score + cp.upsolve_score) as total_score, 
				cp.joined_at,
				MAX(ar.ac_time) as last_ac,
				cp.joined_after_end
			FROM contest_participants cp
			JOIN users u ON cp.user_id = u.discord_id
			LEFT JOIN ac_records ar
				ON cp.contest_id = ar.contest_id
				AND cp.user_id = ar.user_id
			WHERE cp.contest_id = ?
			GROUP BY cp.user_id, u.username, cp.score, cp.upsolve_score, cp.joined_at, cp.joined_after_end
			ORDER BY 
				(cp.score + cp.upsolve_score) DESC, 
				CASE WHEN MAX(ar.ac_time) IS NULL THEN 1 ELSE 0 END ASC,
				MAX(ar.ac_time) ASC, 
				cp.joined_at ASC
		`
	}

	rows, err := db.Query(query, contestID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var participants []ContestParticipant
	for rows.Next() {
		var p ContestParticipant
		var lastACStr *string
		var joinedAfterEndInt int

		if err := rows.Scan(&p.UserID, &p.Username, &p.Score, &p.JoinedAt, &lastACStr, &joinedAfterEndInt); err != nil {
			return nil, err
		}
		p.JoinedAfterEnd = joinedAfterEndInt == 1

		if lastACStr != nil {
			if parsedTime, ok := parseSQLiteTime(*lastACStr); ok {
				p.LastAC = &parsedTime
			}
		}

		participants = append(participants, p)
	}
	return participants, nil
}

// 初AC時にスコアとAC記録を保存する
// isUpsolve=false: 本番スコア (score) に加算
// isUpsolve=true : 終了後スコア (upsolve_score) に加算（本番スコア・ユーザーレートには影響させない）
func AddScoreIfFirstAC(userID, problemID, contestID string, isUpsolve bool, submittedAt time.Time) (bool, int, error) {
	if contestID == "" {
		return false, 0, nil
	}

	// 1. すでにこのコンテストでAC済みかチェック（本番でAC済みなら終了後の再ACも加算しない）
	var dummy string
	err := db.QueryRow("SELECT user_id FROM ac_records WHERE user_id = ? AND problem_id = ? AND contest_id = ?", userID, problemID, contestID).Scan(&dummy)
	if err == nil {
		return false, 0, nil
	}

	// 2. 問題の配点を取得
	var score int
	err = db.QueryRow("SELECT score FROM problems WHERE name = ?", problemID).Scan(&score)
	if err != nil {
		score = 100
	}

	// 3. トランザクションでスコア加算・AC記録・ranking_finalized解除を実行
	//    (rating_calculated は意図的に変更しないため、確定済みユーザーレートは変動しない)
	tx, err := db.Begin()
	if err != nil {
		return false, 0, err
	}
	defer tx.Rollback()

	if isUpsolve {
		// 終了後に未登録だった場合は joined_after_end=1 で自動登録
		_, err = tx.Exec(`
			INSERT INTO contest_participants (contest_id, user_id, score, upsolve_score, joined_after_end, joined_at)
			VALUES (?, ?, 0, ?, 1, ?)
			ON CONFLICT(contest_id, user_id) DO UPDATE SET upsolve_score = upsolve_score + excluded.upsolve_score
		`, contestID, userID, score, submittedAt)
		if err != nil {
			return false, 0, err
		}
	} else {
		_, err = tx.Exec("UPDATE contest_participants SET score = score + ? WHERE contest_id = ? AND user_id = ?", score, contestID, userID)
		if err != nil {
			return false, 0, err
		}
	}

	upsolveFlag := 0
	if isUpsolve {
		upsolveFlag = 1
	}
	_, err = tx.Exec(
		"INSERT INTO ac_records (user_id, problem_id, contest_id, ac_time, is_upsolve) VALUES (?, ?, ?, ?, ?)",
		userID, problemID, contestID, submittedAt, upsolveFlag,
	)
	if err != nil {
		return false, 0, err
	}

	// ranking.json を次回同期で更新するため確定フラグのみ解除
	_, err = tx.Exec("UPDATE contests SET ranking_finalized = 0 WHERE id = ?", contestID)
	if err != nil {
		return false, 0, err
	}

	if err := tx.Commit(); err != nil {
		return false, 0, err
	}
	return true, score, nil
}

func getAllContestIDs() ([]string, error) {
	rows, err := db.Query("SELECT id FROM contests ORDER BY start_time DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, nil
}

func ensureContestRankingFinalizedColumn() error {
	rows, err := db.Query("PRAGMA table_info(contests)")
	if err != nil {
		return err
	}
	defer rows.Close()

	hasColumn := false
	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dfltValue sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dfltValue, &pk); err != nil {
			return err
		}
		if name == "ranking_finalized" {
			hasColumn = true
			break
		}
	}

	if !hasColumn {
		if _, err := db.Exec("ALTER TABLE contests ADD COLUMN ranking_finalized INTEGER NOT NULL DEFAULT 0"); err != nil {
			return err
		}
		log.Println("[DB] contests テーブルに ranking_finalized カラムを追加しました。")
	}
	return nil
}

type ContestExportTarget struct {
	ID      string
	EndTime time.Time
}

// ランキング未確定 (ranking_finalized = 0) のコンテストのみ取得する
func getUnfinalizedContests() ([]ContestExportTarget, error) {
	rows, err := db.Query("SELECT id, end_time FROM contests WHERE ranking_finalized = 0 ORDER BY start_time DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var targets []ContestExportTarget
	for rows.Next() {
		var c ContestExportTarget
		if err := rows.Scan(&c.ID, &c.EndTime); err != nil {
			return nil, err
		}
		targets = append(targets, c)
	}
	return targets, nil
}

// コンテストのランキング確定フラグを更新する
func setContestRankingFinalized(contestID string, finalized bool) error {
	val := 0
	if finalized {
		val = 1
	}
	_, err := db.Exec("UPDATE contests SET ranking_finalized = ? WHERE id = ?", val, contestID)
	return err
}

type ContestACRecord struct {
	ProblemID       string
	Score           int
	RawScore        *float64
	SubmissionCount int
	CaseScores      map[string]float64
	ACTime          time.Time
	IsUpsolve       bool
}

// 指定コンテストのAC記録を取得する (officialOnly=true の場合は時間内ACのみ)
func getContestACRecordsDB(contestID string, officialOnly bool) (map[string]map[string]ContestACRecord, error) {
	if getContestType(contestID) == "heuristic" {
		agg, err := computeHeuristicStandings(contestID, !officialOnly)
		if err != nil {
			return nil, err
		}
		return agg.acRecords, nil
	}
	query := `
		SELECT 
			ar.user_id,
			ar.problem_id,
			COALESCE(p.score, 100) as score,
			ar.ac_time,
			ar.is_upsolve
		FROM ac_records ar
		LEFT JOIN problems p ON ar.problem_id = p.name
		WHERE ar.contest_id = ?
	`
	if officialOnly {
		query += " AND ar.is_upsolve = 0"
	}

	rows, err := db.Query(query, contestID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	records := make(map[string]map[string]ContestACRecord)
	for rows.Next() {
		var userID, problemID, acTimeStr string
		var score, isUpsolveInt int
		if err := rows.Scan(&userID, &problemID, &score, &acTimeStr, &isUpsolveInt); err != nil {
			return nil, err
		}

		acTime, ok := parseSQLiteTime(acTimeStr)
		if !ok {
			continue
		}

		if records[userID] == nil {
			records[userID] = make(map[string]ContestACRecord)
		}
		records[userID][problemID] = ContestACRecord{
			ProblemID: problemID,
			Score:     score,
			ACTime:    acTime,
			IsUpsolve: isUpsolveInt == 1,
		}
	}
	return records, nil
}

func hasColumn(tableName, colName string) (bool, error) {
	rows, err := db.Query("PRAGMA table_info(" + tableName + ")")
	if err != nil {
		return false, err
	}
	defer rows.Close()

	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dfltValue sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dfltValue, &pk); err != nil {
			return false, err
		}
		if name == colName {
			return true, nil
		}
	}
	return false, nil
}

func addColumnIfMissing(tableName, colName, alterSQL string) error {
	exists, err := hasColumn(tableName, colName)
	if err != nil {
		return err
	}
	if !exists {
		if _, err := db.Exec(alterSQL); err != nil {
			return err
		}
		log.Printf("[DB] %s テーブルに %s カラムを追加しました。\n", tableName, colName)
	}
	return nil
}

func ensureRatingColumns() error {
	migrations := []struct {
		table string
		col   string
		sql   string
	}{
		{"users", "display_name", "ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''"},
		{"users", "avatar_url", "ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''"},
		{"users", "rating", "ALTER TABLE users ADD COLUMN rating INTEGER NOT NULL DEFAULT 0"},
		{"users", "inner_rating", "ALTER TABLE users ADD COLUMN inner_rating REAL NOT NULL DEFAULT 800.0"},
		{"users", "max_rating", "ALTER TABLE users ADD COLUMN max_rating INTEGER NOT NULL DEFAULT 0"},
		{"users", "rated_matches", "ALTER TABLE users ADD COLUMN rated_matches INTEGER NOT NULL DEFAULT 0"},
		{"contests", "rating_calculated", "ALTER TABLE contests ADD COLUMN rating_calculated INTEGER NOT NULL DEFAULT 0"},
		{"contest_participants", "upsolve_score", "ALTER TABLE contest_participants ADD COLUMN upsolve_score INTEGER NOT NULL DEFAULT 0"},
		{"contest_participants", "joined_after_end", "ALTER TABLE contest_participants ADD COLUMN joined_after_end INTEGER NOT NULL DEFAULT 0"},
		{"ac_records", "is_upsolve", "ALTER TABLE ac_records ADD COLUMN is_upsolve INTEGER NOT NULL DEFAULT 0"},
	}

	for _, m := range migrations {
		if err := addColumnIfMissing(m.table, m.col, m.sql); err != nil {
			return err
		}
	}
	return nil
}

// Discordの表示名・ユーザー名・アイコンURLをDBへ反映する
func updateUserDiscordProfile(discordID, username, displayName, avatarURL string) error {
	_, err := db.Exec(
		`UPDATE users SET username = ?, display_name = ?, avatar_url = ? WHERE discord_id = ?`,
		username, displayName, avatarURL, discordID,
	)
	return err
}

type UserProfileRecord struct {
	DiscordID    string
	Username     string
	DisplayName  string
	AvatarURL    string
	Role         string
	Rating       int
	InnerRating  float64
	MaxRating    int
	RatedMatches int
	RegisteredAt time.Time
}

func getAllUsersFromDB() ([]UserProfileRecord, error) {
	rows, err := db.Query(`
		SELECT discord_id, username, display_name, avatar_url, role, rating, inner_rating, max_rating, rated_matches, registered_at
		FROM users
		ORDER BY rating DESC, max_rating DESC, registered_at ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []UserProfileRecord
	for rows.Next() {
		var u UserProfileRecord
		if err := rows.Scan(
			&u.DiscordID, &u.Username, &u.DisplayName, &u.AvatarURL,
			&u.Role, &u.Rating, &u.InnerRating, &u.MaxRating, &u.RatedMatches, &u.RegisteredAt,
		); err != nil {
			return nil, err
		}
		users = append(users, u)
	}
	return users, nil
}

type ContestBasicInfo struct {
	ID        string
	Title     string
	StartTime time.Time
	EndTime   time.Time
}

// 終了済みコンテストを終了時刻の古い順に全件取得する（レーティング時系列再計算用）
func getFinishedContestsChronological() ([]ContestBasicInfo, error) {
	rows, err := db.Query(`
		SELECT id, title, start_time, end_time
		FROM contests
		ORDER BY end_time ASC, start_time ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	now := time.Now()
	var list []ContestBasicInfo
	for rows.Next() {
		var c ContestBasicInfo
		if err := rows.Scan(&c.ID, &c.Title, &c.StartTime, &c.EndTime); err != nil {
			return nil, err
		}
		if now.After(c.EndTime) {
			list = append(list, c)
		}
	}
	return list, nil
}

// 終了済みかつ未レート計算のコンテストが存在するか確認する
func hasUnratedFinishedContests() (bool, error) {
	rows, err := db.Query(`SELECT end_time FROM contests WHERE rating_calculated = 0`)
	if err != nil {
		return false, err
	}
	defer rows.Close()

	now := time.Now()
	for rows.Next() {
		var endTime time.Time
		if err := rows.Scan(&endTime); err != nil {
			return false, err
		}
		if now.After(endTime) {
			return true, nil
		}
	}
	return false, nil
}

// ユーザーごとの累計AC問題数を取得する
func getUserTotalACCounts() (map[string]int, error) {
	rows, err := db.Query(`SELECT user_id, COUNT(*) FROM ac_records GROUP BY user_id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	counts := make(map[string]int)
	for rows.Next() {
		var userID string
		var cnt int
		if err := rows.Scan(&userID, &cnt); err != nil {
			return nil, err
		}
		counts[userID] = cnt
	}
	return counts, nil
}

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

func getUserRatingHistory(userID string) ([]RatingHistoryRecord, error) {
	rows, err := db.Query(`
		SELECT 
			rh.contest_id,
			COALESCE(c.title, rh.contest_id),
			rh.rank,
			rh.participants_count,
			rh.score,
			rh.performance,
			rh.old_rating,
			rh.new_rating,
			rh.rated_at
		FROM rating_history rh
		LEFT JOIN contests c ON rh.contest_id = c.id
		WHERE rh.user_id = ?
		ORDER BY rh.rated_at ASC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var history []RatingHistoryRecord
	for rows.Next() {
		var h RatingHistoryRecord
		if err := rows.Scan(
			&h.ContestID, &h.ContestTitle, &h.Rank, &h.ParticipantsCount,
			&h.Score, &h.Performance, &h.OldRating, &h.NewRating, &h.RatedAt,
		); err != nil {
			return nil, err
		}
		history = append(history, h)
	}
	return history, nil
}

// 終了済みかつ未レート計算 (rating_calculated = 0) のコンテストを終了時刻の古い順に取得する
func getUnratedFinishedContests() ([]ContestBasicInfo, error) {
	rows, err := db.Query(`
		SELECT id, title, start_time, end_time
		FROM contests
		WHERE rating_calculated = 0
		ORDER BY end_time ASC, start_time ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	now := time.Now()
	var list []ContestBasicInfo
	for rows.Next() {
		var c ContestBasicInfo
		if err := rows.Scan(&c.ID, &c.Title, &c.StartTime, &c.EndTime); err != nil {
			return nil, err
		}
		if now.After(c.EndTime) {
			list = append(list, c)
		}
	}
	return list, nil
}
