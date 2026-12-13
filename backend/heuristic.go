package main

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"math"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/bwmarrin/discordgo"
)

// ==========================================
// 1. DB スキーマ自動初期化・ヘルパー
// ==========================================

var (
	heuristicDBMu   sync.Mutex
	heuristicDBDone bool
)

func ensureHeuristicDB() {
	if db == nil || heuristicDBDone {
		return
	}
	heuristicDBMu.Lock()
	defer heuristicDBMu.Unlock()
	if heuristicDBDone {
		return
	}
	initHeuristicDB()
	heuristicDBDone = true
}

func initHeuristicDB() {
	addColIfMissing := func(table, col, alterSQL string) {
		rows, err := db.Query("PRAGMA table_info(" + table + ")")
		if err != nil {
			return
		}
		defer rows.Close()

		exists := false
		for rows.Next() {
			var cid int
			var name, colType string
			var notNull int
			var dflt *string
			var pk int
			if err := rows.Scan(&cid, &name, &colType, &notNull, &dflt, &pk); err == nil && name == col {
				exists = true
			}
		}
		if !exists {
			if _, err := db.Exec(alterSQL); err != nil {
				log.Printf("[ERROR] [DB] カラム追加失敗 (%s.%s): %v\n", table, col, err)
			} else {
				log.Printf("[INFO] [DB] カラム追加完了: %s.%s\n", table, col)
			}
		}
	}

	addColIfMissing("contests", "contest_type", "ALTER TABLE contests ADD COLUMN contest_type TEXT NOT NULL DEFAULT 'algorithm'")
	addColIfMissing("problems", "problem_type", "ALTER TABLE problems ADD COLUMN problem_type TEXT NOT NULL DEFAULT 'algorithm'")
	addColIfMissing("problems", "score_mode", "ALTER TABLE problems ADD COLUMN score_mode TEXT NOT NULL DEFAULT 'absolute_max'")

	_, err := db.Exec(`
		CREATE TABLE IF NOT EXISTS heuristic_submissions (
			id INTEGER PRIMARY KEY AUTOINCREMENT,
			contest_id TEXT NOT NULL,
			problem_id TEXT NOT NULL,
			user_id TEXT NOT NULL,
			total_raw_score REAL NOT NULL,
			case_scores_json TEXT NOT NULL,
			is_upsolve INTEGER NOT NULL DEFAULT 0,
			submitted_at DATETIME NOT NULL
		);
		CREATE INDEX IF NOT EXISTS idx_hsub_contest_user
			ON heuristic_submissions (contest_id, problem_id, user_id, is_upsolve);
	`)
	if err != nil {
		log.Printf("[ERROR] [DB] heuristic_submissions テーブル作成失敗: %v\n", err)
	}
}

func getContestType(contestID string) string {
	ensureHeuristicDB()
	var cType string
	if err := db.QueryRow("SELECT contest_type FROM contests WHERE id = ?", contestID).Scan(&cType); err == nil && cType == "heuristic" {
		return "heuristic"
	}

	// 既存コンテストで contest_type が 'algorithm' のままでも、
	// 配下にヒューリスティック問題または提出履歴があれば自動補正する
	isHeuristic := false
	problemsDir := filepath.Join("contests", contestID, "problems")
	if entries, err := os.ReadDir(problemsDir); err == nil {
		for _, e := range entries {
			if e.IsDir() && loadProblemHeuristicConfig(contestID, e.Name()).ProblemType == "heuristic" {
				isHeuristic = true
				break
			}
		}
	}
	if !isHeuristic {
		var cnt int
		if err := db.QueryRow("SELECT COUNT(*) FROM heuristic_submissions WHERE contest_id = ?", contestID).Scan(&cnt); err == nil && cnt > 0 {
			isHeuristic = true
		}
	}

	if isHeuristic {
		_, _ = db.Exec("UPDATE contests SET contest_type = 'heuristic' WHERE id = ?", contestID)
		return "heuristic"
	}
	return "algorithm"
}

func setContestTypeDB(contestID, contestType string) error {
	ensureHeuristicDB()
	if contestType != "heuristic" {
		contestType = "algorithm"
	}
	_, err := db.Exec("UPDATE contests SET contest_type = ? WHERE id = ?", contestType, contestID)
	return err
}

// /import_md のコマンド引数 (type) またはフロントマター (contest_type / heuristic) からコンテスト種別を判定する
func resolveContestTypeFromImport(data discordgo.ApplicationCommandInteractionData, meta map[string]string) string {
	for _, opt := range data.Options {
		if opt.Name == "type" {
			if v := strings.TrimSpace(opt.StringValue()); v == "heuristic" || v == "algorithm" {
				return v
			}
		}
	}
	if strings.EqualFold(strings.TrimSpace(meta["contest_type"]), "heuristic") ||
		strings.EqualFold(strings.TrimSpace(meta["heuristic"]), "true") {
		return "heuristic"
	}
	return "algorithm"
}

func upsertHeuristicProblemDB(name, title, authorID, scoreMode string) error {
	ensureHeuristicDB()

	if !isProblemExists(name) {
		registerProblemToDB(name, title, authorID, 0)
	}

	res, err := db.Exec(`
		UPDATE problems
		SET title = ?, score = 0, problem_type = 'heuristic', score_mode = ?
		WHERE name = ?
	`, title, scoreMode, name)
	if err != nil {
		return err
	}
	if affected, err := res.RowsAffected(); err == nil && affected == 0 {
		return fmt.Errorf("problems テーブルへの登録に失敗しました (name=%s)", name)
	}
	return nil
}

// ==========================================
// 2. 設定・スコア記録・順位集計
// ==========================================

type HeuristicConfigMeta struct {
	ProblemType    string  `json:"problem_type"`
	ScoreMode      string  `json:"score_mode"`
	RelativeScale  int64   `json:"relative_scale"`
	PartialScoring bool    `json:"partial_scoring"`
	ScorerFile     string  `json:"scorer_file"`
	TimeLimit      float64 `json:"time_limit"`
	MemoryLimit    int     `json:"memory_limit"`
}

type HeuristicJudgeResult struct {
	Valid         bool
	TotalRawScore float64
	CaseScores    map[string]float64
}

func loadProblemHeuristicConfig(contestID, problemID string) HeuristicConfigMeta {
	cfg := HeuristicConfigMeta{
		ProblemType:   "algorithm",
		ScoreMode:     "absolute_max",
		RelativeScale: 1000000000,
		TimeLimit:     2.0,
		MemoryLimit:   1024,
	}

	paths := []string{filepath.Join("problems", problemID, "config.json")}
	if contestID != "" {
		paths = append([]string{filepath.Join("contests", contestID, "problems", problemID, "config.json")}, paths...)
	}

	for _, p := range paths {
		if data, err := os.ReadFile(p); err == nil {
			_ = json.Unmarshal(data, &cfg)
			break
		}
	}
	if cfg.RelativeScale <= 0 {
		cfg.RelativeScale = 1000000000
	}
	if cfg.ScoreMode == "" {
		cfg.ScoreMode = "absolute_max"
	}
	return cfg
}

func RecordHeuristicSubmission(
	userID, problemID, contestID string,
	totalRawScore float64,
	caseScores map[string]float64,
	isUpsolve bool,
	submittedAt time.Time,
) (bestUpdated bool, prevBest float64, err error) {
	ensureHeuristicDB()
	if contestID == "" {
		return false, 0, nil
	}

	upsolveFlag := 0
	if isUpsolve {
		upsolveFlag = 1
	}

	var prevPtr *float64
	_ = db.QueryRow(`
		SELECT MAX(total_raw_score)
		FROM heuristic_submissions
		WHERE contest_id = ? AND problem_id = ? AND user_id = ? AND is_upsolve = ?
	`, contestID, problemID, userID, upsolveFlag).Scan(&prevPtr)

	if prevPtr == nil {
		bestUpdated = true
	} else {
		prevBest = *prevPtr
		if totalRawScore > prevBest {
			bestUpdated = true
		}
	}

	caseJSON, err := json.Marshal(caseScores)
	if err != nil {
		return false, 0, err
	}

	tx, err := db.Begin()
	if err != nil {
		return false, 0, err
	}
	defer tx.Rollback()

	if isUpsolve {
		_, err = tx.Exec(`
			INSERT INTO contest_participants (contest_id, user_id, score, upsolve_score, joined_after_end, joined_at)
			VALUES (?, ?, 0, 0, 1, ?)
			ON CONFLICT(contest_id, user_id) DO NOTHING
		`, contestID, userID, submittedAt)
		if err != nil {
			return false, 0, err
		}
	}

	_, err = tx.Exec(`
		INSERT INTO heuristic_submissions
			(contest_id, problem_id, user_id, total_raw_score, case_scores_json, is_upsolve, submitted_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, contestID, problemID, userID, totalRawScore, string(caseJSON), upsolveFlag, submittedAt)
	if err != nil {
		return false, 0, err
	}

	_, _ = tx.Exec(`
		INSERT OR IGNORE INTO ac_records (user_id, problem_id, contest_id, ac_time, is_upsolve)
		VALUES (?, ?, ?, ?, ?)
	`, userID, problemID, contestID, submittedAt, upsolveFlag)

	_, err = tx.Exec("UPDATE contests SET ranking_finalized = 0 WHERE id = ?", contestID)
	if err != nil {
		return false, 0, err
	}

	if err := tx.Commit(); err != nil {
		return false, 0, err
	}
	return bestUpdated, prevBest, nil
}

type heuristicAggregated struct {
	participants []ContestParticipant
	acRecords    map[string]map[string]ContestACRecord
}

func getHeuristicContestScoreMode(contestID string) string {
	ensureHeuristicDB()
	problemsDir := filepath.Join("contests", contestID, "problems")
	entries, err := os.ReadDir(problemsDir)
	if err == nil {
		for _, e := range entries {
			if e.IsDir() {
				cfg := loadProblemHeuristicConfig(contestID, e.Name())
				if cfg.ScoreMode != "" {
					return cfg.ScoreMode
				}
			}
		}
	}
	return "absolute_max"
}

func computeHeuristicStandings(contestID string, includeUpsolve bool) (*heuristicAggregated, error) {
	ensureHeuristicDB()

	pQuery := `
		SELECT cp.user_id, u.username, cp.joined_at, cp.joined_after_end
		FROM contest_participants cp
		JOIN users u ON cp.user_id = u.discord_id
		WHERE cp.contest_id = ?
	`
	if !includeUpsolve {
		pQuery += " AND cp.joined_after_end = 0"
	}

	pRows, err := db.Query(pQuery, contestID)
	if err != nil {
		return nil, err
	}
	defer pRows.Close()

	pMap := make(map[string]*ContestParticipant)
	for pRows.Next() {
		var p ContestParticipant
		var joinedAfterInt int
		if err := pRows.Scan(&p.UserID, &p.Username, &p.JoinedAt, &joinedAfterInt); err != nil {
			return nil, err
		}
		p.JoinedAfterEnd = joinedAfterInt == 1
		pMap[p.UserID] = &p
	}

	sQuery := `
		SELECT problem_id, user_id, total_raw_score, case_scores_json, is_upsolve, submitted_at
		FROM heuristic_submissions
		WHERE contest_id = ?
	`
	if !includeUpsolve {
		sQuery += " AND is_upsolve = 0"
	}
	sQuery += " ORDER BY submitted_at ASC, id ASC"

	sRows, err := db.Query(sQuery, contestID)
	if err != nil {
		return nil, err
	}
	defer sRows.Close()

	type subSnap struct {
		rawScore    float64
		caseScores  map[string]float64
		isUpsolve   bool
		submittedAt time.Time
	}

	chosen := make(map[string]map[string]subSnap)
	subCounts := make(map[string]map[string]int)
	probConfigs := make(map[string]HeuristicConfigMeta)

	for sRows.Next() {
		var probID, userID, caseJSON, subTimeStr string
		var rawScore float64
		var isUpsolveInt int
		if err := sRows.Scan(&probID, &userID, &rawScore, &caseJSON, &isUpsolveInt, &subTimeStr); err != nil {
			return nil, err
		}
		if _, ok := pMap[userID]; !ok {
			continue
		}

		subTime, ok := parseSQLiteTime(subTimeStr)
		if !ok {
			subTime = time.Now()
		}

		cfg, exists := probConfigs[probID]
		if !exists {
			cfg = loadProblemHeuristicConfig(contestID, probID)
			probConfigs[probID] = cfg
		}

		cases := make(map[string]float64)
		_ = json.Unmarshal([]byte(caseJSON), &cases)

		if chosen[probID] == nil {
			chosen[probID] = make(map[string]subSnap)
		}
		if subCounts[probID] == nil {
			subCounts[probID] = make(map[string]int)
		}
		subCounts[probID][userID]++

		prev, hasPrev := chosen[probID][userID]
		switch cfg.ScoreMode {
		case "absolute_max":
			if !hasPrev || rawScore > prev.rawScore {
				chosen[probID][userID] = subSnap{rawScore, cases, isUpsolveInt == 1, subTime}
			}
		default:
			chosen[probID][userID] = subSnap{rawScore, cases, isUpsolveInt == 1, subTime}
		}
	}

	acRecords := make(map[string]map[string]ContestACRecord)

	for probID, userSubs := range chosen {
		cfg := probConfigs[probID]

		caseBest := make(map[string]float64)
		if cfg.ScoreMode == "relative_max" || cfg.ScoreMode == "relative_min" {
			for _, snap := range userSubs {
				for cName, val := range snap.caseScores {
					if val <= 0 {
						continue
					}
					cur, exists := caseBest[cName]
					if !exists {
						caseBest[cName] = val
					} else if cfg.ScoreMode == "relative_max" && val > cur {
						caseBest[cName] = val
					} else if cfg.ScoreMode == "relative_min" && val < cur {
						caseBest[cName] = val
					}
				}
			}
		}

		for userID, snap := range userSubs {
			var finalScore int
			switch cfg.ScoreMode {
			case "relative_max":
				var sum int64
				for cName, val := range snap.caseScores {
					best := caseBest[cName]
					if best > 0 && val > 0 {
						sum += int64(math.Round(float64(cfg.RelativeScale) * (val / best)))
					}
				}
				finalScore = int(sum)
			case "relative_min":
				var sum int64
				for cName, val := range snap.caseScores {
					best := caseBest[cName]
					if best > 0 && val > 0 {
						sum += int64(math.Round(float64(cfg.RelativeScale) * (best / val)))
					}
				}
				finalScore = int(sum)
			default:
				finalScore = int(math.Round(snap.rawScore))
			}

			p := pMap[userID]
			p.Score += finalScore
			tCopy := snap.submittedAt
			if p.LastAC == nil || tCopy.After(*p.LastAC) {
				p.LastAC = &tCopy
			}

			if acRecords[userID] == nil {
				acRecords[userID] = make(map[string]ContestACRecord)
			}
			rawCopy := snap.rawScore
			acRecords[userID][probID] = ContestACRecord{
				ProblemID:       probID,
				Score:           finalScore,
				RawScore:        &rawCopy,
				SubmissionCount: subCounts[probID][userID],
				CaseScores:      snap.caseScores,
				ACTime:          snap.submittedAt,
				IsUpsolve:       snap.isUpsolve,
			}
		}
	}

	result := make([]ContestParticipant, 0, len(pMap))
	for _, p := range pMap {
		result = append(result, *p)
	}
	sort.Slice(result, func(i, j int) bool {
		if result[i].Score != result[j].Score {
			return result[i].Score > result[j].Score
		}
		if (result[i].LastAC == nil) != (result[j].LastAC == nil) {
			return result[i].LastAC != nil
		}
		if result[i].LastAC != nil && result[j].LastAC != nil && !result[i].LastAC.Equal(*result[j].LastAC) {
			return result[i].LastAC.Before(*result[j].LastAC)
		}
		return result[i].JoinedAt.Before(result[j].JoinedAt)
	})

	return &heuristicAggregated{participants: result, acRecords: acRecords}, nil
}

// ==========================================
// 3. Discord コマンド: /create_heuristic_problem
// ==========================================

func handleCreateHeuristicProblem(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	ensureHeuristicDB()

	role, isReg, err := getUserRole(user.ID)
	if err != nil || !isReg || (role != "admin" && role != "staff") {
		respondEphemeral(s, i, "権限エラー: このコマンドは Admin / Staff のみ実行できます。")
		return
	}

	var problemID, title, scoreMode string
	var statementAtt, testcasesAtt, scorerAtt, configAtt *discordgo.MessageAttachment

	for _, opt := range data.Options {
		switch opt.Name {
		case "name":
			problemID = strings.TrimSpace(opt.StringValue())
		case "title":
			title = strings.TrimSpace(opt.StringValue())
		case "score_mode":
			scoreMode = opt.StringValue()
		case "statement":
			statementAtt = data.Resolved.Attachments[opt.Value.(string)]
		case "testcases":
			testcasesAtt = data.Resolved.Attachments[opt.Value.(string)]
		case "scorer":
			scorerAtt = data.Resolved.Attachments[opt.Value.(string)]
		case "config":
			configAtt = data.Resolved.Attachments[opt.Value.(string)]
		}
	}

	if problemID == "" || strings.ContainsAny(problemID, `/\. `) {
		respondEphemeral(s, i, "❌ エラー: 問題IDには半角英数字・アンダースコア・ハイフンのみ使用できます。")
		return
	}
	if statementAtt == nil || testcasesAtt == nil || scorerAtt == nil {
		respondEphemeral(s, i, "❌ エラー: 問題文・テストケース・Scorer の添付が不足しています。")
		return
	}

	scorerExt := filepath.Ext(scorerAtt.Filename)
	if _, ok := SupportedLanguages[scorerExt]; !ok {
		respondEphemeral(s, i, fmt.Sprintf("❌ エラー: Scorer の拡張子 `%s` は languages.json に未登録です。", scorerExt))
		return
	}

	_ = s.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseDeferredChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{Flags: discordgo.MessageFlagsEphemeral},
	})
	reply := func(msg string) {
		_, _ = s.FollowupMessageCreate(i.Interaction, true, &discordgo.WebhookParams{
			Content: msg,
			Flags:   discordgo.MessageFlagsEphemeral,
		})
	}

	downloadBytes := func(url string) ([]byte, error) {
		resp, err := http.Get(url)
		if err != nil {
			return nil, err
		}
		defer resp.Body.Close()
		return io.ReadAll(resp.Body)
	}

	stmtBytes, err := downloadBytes(statementAtt.URL)
	if err != nil {
		reply("❌ 問題文のダウンロードに失敗しました。")
		return
	}
	zipBytes, err := downloadBytes(testcasesAtt.URL)
	if err != nil {
		reply("❌ テストケース(.zip)のダウンロードに失敗しました。")
		return
	}
	scorerBytes, err := downloadBytes(scorerAtt.URL)
	if err != nil {
		reply("❌ Scorer のダウンロードに失敗しました。")
		return
	}

	cfg := HeuristicConfigMeta{
		ProblemType:    "heuristic",
		ScoreMode:      scoreMode,
		RelativeScale:  1000000000,
		PartialScoring: false,
		ScorerFile:     "scorer" + scorerExt,
		TimeLimit:      2.0,
		MemoryLimit:    1024,
	}
	if configAtt != nil {
		if cfgBytes, err := downloadBytes(configAtt.URL); err == nil {
			_ = json.Unmarshal(cfgBytes, &cfg)
		}
	}
	cfg.ProblemType = "heuristic"
	cfg.ScoreMode = scoreMode
	cfg.ScorerFile = "scorer" + scorerExt
	if cfg.TimeLimit <= 0 {
		cfg.TimeLimit = 2.0
	}
	if cfg.MemoryLimit <= 0 {
		cfg.MemoryLimit = 1024
	}
	if cfg.RelativeScale <= 0 {
		cfg.RelativeScale = 1000000000
	}

	probDir := filepath.Join("problems", problemID)
	inDir := filepath.Join(probDir, "in")
	_ = os.RemoveAll(inDir)
	if err := os.MkdirAll(inDir, os.ModePerm); err != nil {
		reply("❌ 問題ディレクトリの作成に失敗しました。")
		return
	}

	if err := os.WriteFile(filepath.Join(probDir, "statement.md"), stmtBytes, 0644); err != nil {
		reply("❌ statement.md の保存に失敗しました。")
		return
	}
	if err := os.WriteFile(filepath.Join(probDir, cfg.ScorerFile), scorerBytes, 0644); err != nil {
		reply("❌ Scorer の保存に失敗しました。")
		return
	}
	cfgJSON, _ := json.MarshalIndent(cfg, "", "  ")
	if err := os.WriteFile(filepath.Join(probDir, "config.json"), cfgJSON, 0644); err != nil {
		reply("❌ config.json の保存に失敗しました。")
		return
	}

	zr, err := zip.NewReader(bytes.NewReader(zipBytes), int64(len(zipBytes)))
	if err != nil {
		reply("❌ testcases.zip の展開に失敗しました。")
		return
	}

	caseCount := 0
	for _, f := range zr.File {
		if f.FileInfo().IsDir() || strings.HasPrefix(f.Name, "__MACOSX") {
			continue
		}
		base := filepath.Base(f.Name)
		if strings.HasPrefix(base, ".") {
			continue
		}
		ext := strings.ToLower(filepath.Ext(base))
		if ext != ".in" && ext != ".txt" {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			continue
		}
		content, err := io.ReadAll(rc)
		rc.Close()
		if err != nil {
			continue
		}
		if err := os.WriteFile(filepath.Join(inDir, base), content, 0644); err == nil {
			caseCount++
		}
	}

	if caseCount == 0 {
		reply("❌ エラー: testcases.zip 内に `.in` または `.txt` の入力ファイルが見つかりませんでした。")
		return
	}

	if err := upsertHeuristicProblemDB(problemID, title, user.ID, scoreMode); err != nil {
		reply(fmt.Sprintf("❌ DB登録に失敗しました: %v", err))
		return
	}

	reply(fmt.Sprintf(
		"✅ ヒューリスティック問題を作成しました！\n- 問題ID: `%s`\n- タイトル: %s\n- スコア方式: `%s`\n- Scorer: `%s`\n- 入力ケース数: `%d` 件\n- 制限: `%.1fs` / `%dMB`（部分点有効: `%v`）\n\n次に `/test_problem` で想定解の採点を検証し、`/add_problem` でコンテストへ追加してください。",
		problemID, title, scoreMode, cfg.ScorerFile, caseCount, cfg.TimeLimit, cfg.MemoryLimit, cfg.PartialScoring,
	))
}

// ==========================================
// 4. ヒューリスティック専用ジャッジ本体
// ==========================================

var tmpPathRegex = regexp.MustCompile(`/tmp\b`)

func isolateTmpPath(cmd, workDir string) string {
	return tmpPathRegex.ReplaceAllString(cmd, workDir)
}

type ScorerJSONOutput struct {
	Score   float64 `json:"score"`
	Valid   *bool   `json:"valid,omitempty"`
	Message string  `json:"message,omitempty"`
}

func parseScorerOutput(stdout string) (float64, string, bool, error) {
	trimmed := strings.TrimSpace(stdout)
	if trimmed == "" {
		return 0, "Scorer出力が空です", false, fmt.Errorf("empty scorer output")
	}

	if strings.HasPrefix(trimmed, "{") {
		var js ScorerJSONOutput
		if err := json.Unmarshal([]byte(trimmed), &js); err != nil {
			return 0, "Scorer JSON解析失敗", false, err
		}
		valid := true
		if js.Valid != nil {
			valid = *js.Valid
		}
		if math.IsNaN(js.Score) || math.IsInf(js.Score, 0) {
			return 0, "不正なスコア値", false, fmt.Errorf("invalid float")
		}
		return js.Score, js.Message, valid, nil
	}

	lines := strings.Split(trimmed, "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(lines[i])
		if line == "" {
			continue
		}
		lower := strings.ToLower(line)
		numPart := line
		if strings.HasPrefix(lower, "score") {
			if idx := strings.IndexAny(line, "=:"); idx != -1 {
				numPart = strings.TrimSpace(line[idx+1:])
			}
		}
		fields := strings.Fields(numPart)
		if len(fields) > 0 {
			if val, err := strconv.ParseFloat(fields[0], 64); err == nil && !math.IsNaN(val) && !math.IsInf(val, 0) {
				return val, "", true, nil
			}
		}
	}

	return 0, "スコア数値を読み取れませんでした", false, fmt.Errorf("no numeric score in %q", trimmed)
}

func runHeuristicJudgeLogic(sub Submission, problemDir string, cfg HeuristicConfigMeta) (string, string, *HeuristicJudgeResult) {
	inDir := filepath.Join(problemDir, "in")
	inFiles, err := os.ReadDir(inDir)
	if err != nil {
		log.Printf("[ERROR] [JUDGE] テストケース(in)が見つかりません: %s (%v)\n", inDir, err)
		return "IE (Internal Error)", "", &HeuristicJudgeResult{Valid: false}
	}

	sandboxContainer := "discoder-sandbox"
	ext := filepath.Ext(sub.Filename)
	langConfig, ok := SupportedLanguages[ext]
	if !ok {
		return "CE (未対応の言語)", "", &HeuristicJudgeResult{Valid: false}
	}

	if cfg.ScorerFile == "" {
		return "IE (Scorer未設定)", "", &HeuristicJudgeResult{Valid: false}
	}
	scorerHostPath := filepath.Join(problemDir, cfg.ScorerFile)
	if _, err := os.Stat(scorerHostPath); err != nil {
		return "IE (Scorerファイル不在)", "", &HeuristicJudgeResult{Valid: false}
	}
	scorerExt := filepath.Ext(cfg.ScorerFile)
	scorerLang, ok := SupportedLanguages[scorerExt]
	if !ok {
		return "IE (Scorer言語未対応)", "", &HeuristicJudgeResult{Valid: false}
	}

	runID := fmt.Sprintf("%d_%s", time.Now().UnixNano(), sub.UserID)
	subWorkDir := "/tmp/sub_" + runID
	scorerWorkDir := "/tmp/scorer_" + runID
	hostTmpOutDir := filepath.Join("tmp_judge", runID)
	_ = os.MkdirAll(hostTmpOutDir, os.ModePerm)
	defer os.RemoveAll(hostTmpOutDir)

	_ = exec.Command("docker", "exec", sandboxContainer, "mkdir", "-p", subWorkDir, scorerWorkDir).Run()
	defer exec.Command("docker", "exec", sandboxContainer, "rm", "-rf", subWorkDir, scorerWorkDir).Run()

	// 1. 提出コードのコンパイル
	compileCmd := isolateTmpPath(strings.ReplaceAll(langConfig.CompileCmd, "{filepath}", filepath.ToSlash(sub.FilePath)), subWorkDir)
	runCmd := isolateTmpPath(strings.ReplaceAll(langConfig.RunCmd, "{filepath}", filepath.ToSlash(sub.FilePath)), subWorkDir)
	if compileCmd != "" {
		cmd := exec.Command("docker", "exec", sandboxContainer, "sh", "-c", compileCmd)
		out, err := cmd.CombinedOutput()
		if err != nil {
			errMsg := strings.TrimSpace(string(out))
			if len(errMsg) > 1000 {
				errMsg = string([]rune(errMsg)[:1000]) + "\n... (以降省略)"
			}
			return "CE (コンパイルエラー)", fmt.Sprintf("```text\n%s\n```", errMsg), &HeuristicJudgeResult{Valid: false}
		}
	}

	// 2. Scorer のコンパイル
	scorerCompileCmd := isolateTmpPath(strings.ReplaceAll(scorerLang.CompileCmd, "{filepath}", filepath.ToSlash(scorerHostPath)), scorerWorkDir)
	scorerRunCmd := isolateTmpPath(strings.ReplaceAll(scorerLang.RunCmd, "{filepath}", filepath.ToSlash(scorerHostPath)), scorerWorkDir)
	if scorerCompileCmd != "" {
		cmd := exec.Command("docker", "exec", sandboxContainer, "sh", "-c", scorerCompileCmd)
		out, err := cmd.CombinedOutput()
		if err != nil {
			log.Printf("[ERROR] [JUDGE] Scorer コンパイル失敗 (%s): %s\n", sub.ProblemID, string(out))
			return "IE (Scorerコンパイルエラー)", "", &HeuristicJudgeResult{Valid: false}
		}
	}

	var runArgs []string
	if needsShell(runCmd) {
		runArgs = []string{"sh", "-c", "exec " + runCmd}
	} else {
		runArgs = strings.Fields(runCmd)
	}

	timeLimitMs := int64(math.Round(cfg.TimeLimit * 1000))
	memoryLimitKB := int64(cfg.MemoryLimit) * 1024
	goTimeout := time.Duration(timeLimitMs)*time.Millisecond + 5*time.Second

	caseScores := make(map[string]float64)
	var detailLines []string
	var maxTimeUs int64
	var maxMemoryKB int64
	var totalRawScore float64
	var firstErrorStatus string
	acCount := 0
	totalCases := 0

	// 3. 各テストケースを実行・採点
	for _, file := range inFiles {
		if file.IsDir() {
			continue
		}
		fExt := strings.ToLower(filepath.Ext(file.Name()))
		if fExt != ".in" && fExt != ".txt" {
			continue
		}
		totalCases++

		baseName := strings.TrimSuffix(file.Name(), filepath.Ext(file.Name()))
		inPath := filepath.Join(inDir, file.Name())
		containerInPath := "/host/" + strings.TrimPrefix(filepath.ToSlash(inPath), "/")

		dockerArgs := []string{
			"exec", sandboxContainer,
			"/usr/local/bin/discoder-runner",
			strconv.FormatInt(timeLimitMs, 10),
			strconv.FormatInt(memoryLimitKB, 10),
			containerInPath,
			"--",
		}
		dockerArgs = append(dockerArgs, runArgs...)

		cmd := exec.Command("docker", dockerArgs...)
		var outBuf, errBuf bytes.Buffer
		cmd.Stdout = &outBuf
		cmd.Stderr = &errBuf

		if err := cmd.Start(); err != nil {
			firstErrorStatus = "IE"
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE", baseName))
			continue
		}

		done := make(chan error, 1)
		go func() { done <- cmd.Wait() }()

		var isGoTimeout bool
		select {
		case <-time.After(goTimeout):
			cmd.Process.Kill()
			<-done
			isGoTimeout = true
		case <-done:
		}

		if isGoTimeout {
			if firstErrorStatus == "" {
				firstErrorStatus = "IE"
			}
			caseScores[baseName] = 0
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (監視タイムアウト)", baseName))
			continue
		}

		var metrics RunnerMetrics
		if err := json.Unmarshal(bytes.TrimSpace(errBuf.Bytes()), &metrics); err != nil {
			if firstErrorStatus == "" {
				firstErrorStatus = "IE"
			}
			caseScores[baseName] = 0
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (計測失敗)", baseName))
			continue
		}

		caseTimeUs := metrics.WallUs
		if metrics.CpuUs > caseTimeUs {
			caseTimeUs = metrics.CpuUs
		}
		if caseTimeUs > maxTimeUs {
			maxTimeUs = caseTimeUs
		}
		if metrics.MemKB > maxMemoryKB {
			maxMemoryKB = metrics.MemKB
		}

		timeLabel := formatExecTime(caseTimeUs)
		memMb := float64(metrics.MemKB) / 1024.0

		if metrics.Status != "OK" {
			if firstErrorStatus == "" {
				firstErrorStatus = metrics.Status
			}
			caseScores[baseName] = 0
			icon := "⚠️"
			if metrics.Status == "TLE" {
				icon = "⏳"
			} else if metrics.Status == "MLE" {
				icon = "💥"
			}
			detailLines = append(detailLines, fmt.Sprintf("`%s`: %s %s (%s, %.1f MB)", baseName, icon, metrics.Status, timeLabel, memMb))
			continue
		}

		hostOutPath := filepath.Join(hostTmpOutDir, baseName+".out")
		if err := os.WriteFile(hostOutPath, outBuf.Bytes(), 0644); err != nil {
			if firstErrorStatus == "" {
				firstErrorStatus = "IE"
			}
			caseScores[baseName] = 0
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (出力保存失敗)", baseName))
			continue
		}
		containerOutPath := "/host/" + strings.TrimPrefix(filepath.ToSlash(hostOutPath), "/")

		scoreShell := fmt.Sprintf("timeout 10 %s %q %q", scorerRunCmd, containerInPath, containerOutPath)
		scoreCmd := exec.Command("docker", "exec", sandboxContainer, "sh", "-c", scoreShell)
		var scoreOut, scoreErr bytes.Buffer
		scoreCmd.Stdout = &scoreOut
		scoreCmd.Stderr = &scoreErr

		if err := scoreCmd.Run(); err != nil {
			if firstErrorStatus == "" {
				firstErrorStatus = "WA"
			}
			caseScores[baseName] = 0
			reason := strings.TrimSpace(scoreErr.String())
			if reason == "" {
				reason = strings.TrimSpace(scoreOut.String())
			}
			if len([]rune(reason)) > 60 {
				reason = string([]rune(reason)[:60]) + "..."
			}
			if reason != "" {
				detailLines = append(detailLines, fmt.Sprintf("`%s`: ❌ WA (%s, %.1f MB) - %s", baseName, timeLabel, memMb, reason))
			} else {
				detailLines = append(detailLines, fmt.Sprintf("`%s`: ❌ WA (%s, %.1f MB)", baseName, timeLabel, memMb))
			}
			continue
		}

		scoreVal, msg, valid, parseErr := parseScorerOutput(scoreOut.String())
		if parseErr != nil || !valid {
			if firstErrorStatus == "" {
				firstErrorStatus = "WA"
			}
			caseScores[baseName] = 0
			detailLines = append(detailLines, fmt.Sprintf("`%s`: ❌ WA (%s, %.1f MB) %s", baseName, timeLabel, memMb, msg))
			continue
		}

		acCount++
		caseScores[baseName] = scoreVal
		totalRawScore += scoreVal
		line := fmt.Sprintf("`%s`: ✅ **%.0f** (%s, %.1f MB)", baseName, scoreVal, timeLabel, memMb)
		if msg != "" {
			line += " `" + msg + "`"
		}
		detailLines = append(detailLines, line)
	}

	if totalCases == 0 {
		return "IE (テストケース0件)", "", &HeuristicJudgeResult{Valid: false}
	}

	isSubmissionValid := (acCount == totalCases) || (cfg.PartialScoring && acCount > 0)

	var verdict string
	if acCount == totalCases {
		verdict = fmt.Sprintf("AC (Score: %.0f)", totalRawScore)
	} else if cfg.PartialScoring && acCount > 0 {
		verdict = fmt.Sprintf("Partial AC (%d/%d, Score: %.0f)", acCount, totalCases, totalRawScore)
	} else {
		verdict = fmt.Sprintf("%s (%d/%d AC)", firstErrorStatus, acCount, totalCases)
	}

	header := fmt.Sprintf("🎯 **スコア合計**: `%.0f`（集計方式: `%s` / AC: `%d/%d`）\n", totalRawScore, cfg.ScoreMode, acCount, totalCases)
	details := header + formatDetails(maxTimeUs, maxMemoryKB, cfg.TimeLimit, cfg.MemoryLimit, detailLines)

	return verdict, details, &HeuristicJudgeResult{
		Valid:         isSubmissionValid,
		TotalRawScore: totalRawScore,
		CaseScores:    caseScores,
	}
}
