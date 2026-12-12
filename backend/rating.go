package main

import (
	"encoding/json"
	"fmt"
	"log"
	"math"
	"os"
	"path/filepath"
	"sort"
	"time"

	"github.com/bwmarrin/discordgo"
)

const initialInnerRating = 800.0

// 色レベル定義
type ColorTier struct {
	Name      string
	Hex       string
	MinRating int
	Stability float64 // 色が高いほど1回のコンテストでの変動幅を抑える係数
}

var colorTiers = []ColorTier{
	{Name: "Red", Hex: "#FF0000", MinRating: 2800, Stability: 0.80},
	{Name: "Orange", Hex: "#FF8000", MinRating: 2400, Stability: 0.82},
	{Name: "Yellow", Hex: "#C0C000", MinRating: 2000, Stability: 0.85},
	{Name: "Blue", Hex: "#0000FF", MinRating: 1600, Stability: 0.88},
	{Name: "Cyan", Hex: "#00C0C0", MinRating: 1200, Stability: 0.92},
	{Name: "Green", Hex: "#008000", MinRating: 800, Stability: 0.96},
	{Name: "Brown", Hex: "#804000", MinRating: 400, Stability: 1.00},
	{Name: "Gray", Hex: "#808080", MinRating: 0, Stability: 1.00},
}

func getColorTier(rating int, ratedMatches int) ColorTier {
	if ratedMatches <= 0 {
		return ColorTier{Name: "Unrated", Hex: "#808080", MinRating: 0, Stability: 1.00}
	}
	for _, tier := range colorTiers {
		if rating >= tier.MinRating {
			return tier
		}
	}
	return colorTiers[len(colorTiers)-1]
}

func getDiscordDisplayName(u *discordgo.User) string {
	if u == nil {
		return ""
	}
	if u.GlobalName != "" {
		return u.GlobalName
	}
	return u.Username
}

// Discord APIから全登録ユーザーの最新ユーザー名・表示名・アイコンURLを同期する
func syncAllUserProfilesFromDiscord(s *discordgo.Session) error {
	if s == nil {
		return nil
	}
	users, err := getAllUsersFromDB()
	if err != nil {
		return err
	}

	updated := 0
	for _, u := range users {
		du, err := s.User(u.DiscordID)
		if err != nil {
			log.Printf("[WARN] [PROFILE] Discordユーザー %s (%s) の取得に失敗: %v\n", u.Username, u.DiscordID, err)
			continue
		}
		displayName := getDiscordDisplayName(du)
		avatarURL := du.AvatarURL("256")
		if err := updateUserDiscordProfile(u.DiscordID, du.Username, displayName, avatarURL); err != nil {
			log.Printf("[WARN] [PROFILE] DB更新失敗 (%s): %v\n", u.DiscordID, err)
			continue
		}
		updated++
	}

	log.Printf("[INFO] [PROFILE] Discordプロフィール同期完了 (%d/%d名)\n", updated, len(users))
	return nil
}

// --- レーティング計算内部ロジック ---

type contestProblemInfo struct {
	ID         string
	Score      int
	Difficulty float64
}

// コンテスト配下の問題一覧と配点を取得する（0ACの問題も含めて正確にAC率を出すため）
func loadContestProblems(contestID string, acMap map[string]map[string]ContestACRecord) []contestProblemInfo {
	probScores := make(map[string]int)

	// 1. contests/{contestID}/problems/*/config.json から取得
	problemsDir := filepath.Join("contests", contestID, "problems")
	if entries, err := os.ReadDir(problemsDir); err == nil {
		for _, e := range entries {
			if !e.IsDir() {
				continue
			}
			probID := e.Name()
			score := 100
			cfgPath := filepath.Join(problemsDir, probID, "config.json")
			if data, err := os.ReadFile(cfgPath); err == nil {
				var cfg struct {
					Score int `json:"score"`
				}
				if json.Unmarshal(data, &cfg) == nil && cfg.Score > 0 {
					score = cfg.Score
				}
			}
			probScores[probID] = score
		}
	}

	// 2. 万が一ファイル削除済みでもAC記録に残っている問題を補完
	for _, userACs := range acMap {
		for probID, rec := range userACs {
			if _, ok := probScores[probID]; !ok {
				score := rec.Score
				if score <= 0 {
					score = 100
				}
				probScores[probID] = score
			}
		}
	}

	result := make([]contestProblemInfo, 0, len(probScores))
	for id, score := range probScores {
		result = append(result, contestProblemInfo{ID: id, Score: score})
	}
	sort.Slice(result, func(i, j int) bool {
		return result[i].ID < result[j].ID
	})
	return result
}

// 配点から小・中規模コンテスト向けの事前難易度を推定する
func scoreToPriorDifficulty(score int) float64 {
	s := float64(score)
	var d float64
	switch {
	case s <= 100:
		d = 200.0 * (s / 100.0)
	case s <= 300:
		d = 200.0 + (s-100.0)*3.0 // 100->200, 200->500, 300->800
	default:
		d = 800.0 + (s-300.0)*4.0 // 400->1200, 500->1600, 600->2000
	}
	return clampFloat(d, 100.0, 3200.0)
}

// 参加者の内部レート分布と問題のAC率から、各問題の推定難易度 D_p を算出する (IRT + 配点事前分布)
func estimateProblemDifficulty(innerRatings []float64, acCount int, score int) float64 {
	n := len(innerRatings)
	priorD := scoreToPriorDifficulty(score)
	if n == 0 {
		return priorD
	}

	// ラプラス平滑化で 0% / 100% AC 時の発散を防止
	smoothedAC := (float64(acCount) + 0.5) / (float64(n) + 1.0) * float64(n)

	low, high := -2000.0, 6000.0
	for iter := 0; iter < 60; iter++ {
		mid := (low + high) / 2.0
		expectedAC := 0.0
		for _, r := range innerRatings {
			expectedAC += 1.0 / (1.0 + math.Pow(10.0, (mid-r)/400.0))
		}
		if expectedAC > smoothedAC {
			low = mid // 予測AC数が実測より多い => 問題はもっと難しい
		} else {
			high = mid
		}
	}
	empD := (low + high) / 2.0

	// 参加人数が少ないほど配点ベースの事前分布を重視し、人数が増えるほど実測AC率を重視
	wEmp := float64(n) / (float64(n) + 5.0)
	return wEmp*empD + (1.0-wEmp)*priorD
}

// 対戦相手の内部レート分布と実順位から相対パフォーマンスを算出する
func calcRelativePerformance(innerRatings []float64, effectiveRank float64) float64 {
	low, high := -2000.0, 6000.0
	for iter := 0; iter < 60; iter++ {
		mid := (low + high) / 2.0
		expectedRank := 0.5
		for _, r := range innerRatings {
			expectedRank += 1.0 / (1.0 + math.Pow(10.0, (mid-r)/400.0))
		}
		if expectedRank > effectiveRank {
			low = mid // 予測順位が実順位より低い => パフォーマンスはもっと高い
		} else {
			high = mid
		}
	}
	return (low + high) / 2.0
}

// 解いた問題の配点と推定難易度から問題パフォーマンスを算出する
func calcProblemPerformance(problems []contestProblemInfo, solved map[string]ContestACRecord) float64 {
	k := len(problems)
	if k == 0 {
		return initialInnerRating
	}

	totalScore := 0.0
	sumDiff := 0.0
	actualScore := 0.0
	for _, p := range problems {
		totalScore += float64(p.Score)
		sumDiff += p.Difficulty
		if _, ok := solved[p.ID]; ok {
			actualScore += float64(p.Score)
		}
	}
	avgScore := totalScore / float64(k)
	avgDiff := sumDiff / float64(k)

	// 仮想問題(平均難易度・0.5問分)で平滑化し、0完/全完でも有限のパフォーマンスを求める
	target := actualScore + 0.25*avgScore

	low, high := -2000.0, 6000.0
	for iter := 0; iter < 60; iter++ {
		mid := (low + high) / 2.0
		expectedScore := (0.5 * avgScore) / (1.0 + math.Pow(10.0, (avgDiff-mid)/400.0))
		for _, p := range problems {
			expectedScore += float64(p.Score) / (1.0 + math.Pow(10.0, (p.Difficulty-mid)/400.0))
		}
		if expectedScore < target {
			low = mid
		} else {
			high = mid
		}
	}
	return (low + high) / 2.0
}

// 同点（特に0点組など同一スコア＆同一最終AC時刻）の参加者に公平な平均順位を割り当てる
func computeEffectiveRanks(participants []ContestParticipant) ([]float64, []int) {
	n := len(participants)
	effRanks := make([]float64, n)
	dispRanks := make([]int, n)

	isSameRank := func(a, b ContestParticipant) bool {
		if a.Score != b.Score {
			return false
		}
		if a.LastAC == nil && b.LastAC == nil {
			return true
		}
		if a.LastAC != nil && b.LastAC != nil {
			return a.LastAC.Equal(*b.LastAC)
		}
		return false
	}

	i := 0
	for i < n {
		j := i + 1
		for j < n && isSameRank(participants[i], participants[j]) {
			j++
		}
		avgRank := float64(i+1+j) / 2.0
		for k := i; k < j; k++ {
			effRanks[k] = avgRank
			dispRanks[k] = i + 1
		}
		i = j
	}
	return effRanks, dispRanks
}

func toPositiveRating(raw float64) int {
	if raw < 400.0 {
		return int(math.Round(400.0 * math.Exp((raw-400.0)/400.0)))
	}
	return int(math.Round(raw))
}

func clampFloat(v, minV, maxV float64) float64 {
	if v < minV {
		return minV
	}
	if v > maxV {
		return maxV
	}
	return v
}

// 終了済みの全コンテストを時系列順に処理し、全ユーザーのレーティングと履歴を再計算・保存する
func recalculateAllRatings() error {
	contests, err := getFinishedContestsChronological()
	if err != nil {
		return fmt.Errorf("終了済みコンテスト取得失敗: %w", err)
	}

	type userRatingState struct {
		innerRating  float64
		rating       int
		maxRating    int
		ratedMatches int
	}

	states := make(map[string]*userRatingState)
	getState := func(userID string) *userRatingState {
		if st, ok := states[userID]; ok {
			return st
		}
		st := &userRatingState{innerRating: initialInnerRating}
		states[userID] = st
		return st
	}

	type historyInsert struct {
		contestID         string
		userID            string
		rank              int
		participantsCount int
		score             int
		performance       int
		oldRating         int
		newRating         int
		innerRating       float64
		ratedAt           time.Time
	}

	allHistory := make([]historyInsert, 0)
	ratedContestIDs := make([]string, 0, len(contests))

	for _, c := range contests {
		participants, err := getContestRankingDB(c.ID)
		if err != nil {
			return fmt.Errorf("コンテスト %s のランキング取得失敗: %w", c.ID, err)
		}
		ratedContestIDs = append(ratedContestIDs, c.ID)
		n := len(participants)
		if n == 0 {
			continue
		}

		acMap, err := getContestACRecordsDB(c.ID)
		if err != nil {
			return fmt.Errorf("コンテスト %s のAC記録取得失敗: %w", c.ID, err)
		}

		// コンテスト開始時点の参加者内部レート一覧を収集
		innerRatings := make([]float64, n)
		for idx, p := range participants {
			innerRatings[idx] = getState(p.UserID).innerRating
		}

		// 問題一覧を取得し、AC率と参加者レート分布から各問題の難易度を推定
		problems := loadContestProblems(c.ID, acMap)
		for i := range problems {
			acCount := 0
			for _, p := range participants {
				if userACs, ok := acMap[p.UserID]; ok {
					if _, solved := userACs[problems[i].ID]; solved {
						acCount++
					}
				}
			}
			problems[i].Difficulty = estimateProblemDifficulty(innerRatings, acCount, problems[i].Score)
		}

		effRanks, dispRanks := computeEffectiveRanks(participants)

		// 小・中規模向けパラメータ
		// 1) 相対順位と問題ACの比率 (N=1 -> 0%, N=5 -> 33%, N=9 -> 50%, N=25 -> 75%)
		wRel := float64(n-1) / (float64(n-1) + 8.0)
		// 2) 参加人数による変動重み (N=2 -> 0.33, N=6 -> 0.60, N=16 -> 0.80)
		contestWeight := float64(n) / (float64(n) + 4.0)

		for idx, p := range participants {
			st := getState(p.UserID)
			oldRating := st.rating
			oldInner := st.innerRating
			oldMatches := st.ratedMatches

			relPerf := calcRelativePerformance(innerRatings, effRanks[idx])
			var perf float64
			if len(problems) > 0 {
				probPerf := calcProblemPerformance(problems, acMap[p.UserID])
				perf = wRel*relPerf + (1.0-wRel)*probPerf
			} else {
				perf = relPerf
			}
			perf = clampFloat(perf, -400.0, 3600.0)

			// 参加回数と色レベルに応じた学習率（変動幅）の決定
			baseAlpha := 1.0 / (math.Min(float64(oldMatches), 5.0)*0.6 + 2.0)
			colorStab := getColorTier(oldRating, oldMatches).Stability
			alpha := baseAlpha * contestWeight * colorStab

			newInner := oldInner + alpha*(perf-oldInner)
			newMatches := oldMatches + 1

			// 初参加〜数回の立ち上がり補正（小・中規模向けに緩やかに収束）
			newbiePenalty := 350.0 * math.Pow(0.6, float64(newMatches-1))
			newRating := toPositiveRating(newInner - newbiePenalty)

			st.innerRating = newInner
			st.rating = newRating
			st.ratedMatches = newMatches
			if newRating > st.maxRating {
				st.maxRating = newRating
			}

			allHistory = append(allHistory, historyInsert{
				contestID:         c.ID,
				userID:            p.UserID,
				rank:              dispRanks[idx],
				participantsCount: n,
				score:             p.Score,
				performance:       int(math.Round(perf)),
				oldRating:         oldRating,
				newRating:         newRating,
				innerRating:       newInner,
				ratedAt:           c.EndTime,
			})
		}
	}

	// トランザクションでDBを一括更新
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.Exec(`UPDATE users SET rating = 0, inner_rating = ?, max_rating = 0, rated_matches = 0`, initialInnerRating); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM rating_history`); err != nil {
		return err
	}

	for userID, st := range states {
		if _, err := tx.Exec(
			`UPDATE users SET rating = ?, inner_rating = ?, max_rating = ?, rated_matches = ? WHERE discord_id = ?`,
			st.rating, st.innerRating, st.maxRating, st.ratedMatches, userID,
		); err != nil {
			return err
		}
	}

	for _, h := range allHistory {
		if _, err := tx.Exec(`
			INSERT INTO rating_history
				(contest_id, user_id, rank, participants_count, score, performance, old_rating, new_rating, inner_rating, rated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			h.contestID, h.userID, h.rank, h.participantsCount, h.score,
			h.performance, h.oldRating, h.newRating, h.innerRating, h.ratedAt,
		); err != nil {
			return err
		}
	}

	for _, cid := range ratedContestIDs {
		if _, err := tx.Exec(`UPDATE contests SET rating_calculated = 1 WHERE id = ?`, cid); err != nil {
			return err
		}
	}

	if err := tx.Commit(); err != nil {
		return err
	}

	log.Printf("[INFO] [RATING] レーティング再計算完了 (対象コンテスト: %d件, 計算ユーザー: %d名)\n", len(contests), len(states))
	return nil
}

// --- フロントエンド向け JSON エクスポート ---

type WebUserSummary struct {
	DiscordID    string `json:"discord_id"`
	Username     string `json:"username"`
	DisplayName  string `json:"display_name"`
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

func writeJSONAtomic(filePath string, v interface{}) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	tmpPath := filePath + ".tmp"
	if err := os.WriteFile(tmpPath, data, 0644); err != nil {
		return err
	}
	return os.Rename(tmpPath, filePath)
}

// 全ユーザーのレーティング・名前・アイコン情報を ../frontend/public/users/ に出力する
func exportUsersToWeb() error {
	users, err := getAllUsersFromDB()
	if err != nil {
		return err
	}
	acCounts, err := getUserTotalACCounts()
	if err != nil {
		return err
	}

	usersDir := filepath.Join("..", "frontend", "public", "users")
	if err := os.MkdirAll(usersDir, os.ModePerm); err != nil {
		return err
	}

	nowStr := time.Now().Local().Format(time.RFC3339)
	summaries := make([]WebUserSummary, 0, len(users))

	for _, u := range users {
		displayName := u.DisplayName
		if displayName == "" {
			displayName = u.Username
		}
		tier := getColorTier(u.Rating, u.RatedMatches)

		summary := WebUserSummary{
			DiscordID:    u.DiscordID,
			Username:     u.Username,
			DisplayName:  displayName,
			AvatarURL:    u.AvatarURL,
			Role:         u.Role,
			Rating:       u.Rating,
			MaxRating:    u.MaxRating,
			Color:        tier.Name,
			ColorHex:     tier.Hex,
			RatedMatches: u.RatedMatches,
			TotalAC:      acCounts[u.DiscordID],
			RegisteredAt: u.RegisteredAt.Local().Format(time.RFC3339),
		}
		summaries = append(summaries, summary)

		historyRecords, err := getUserRatingHistory(u.DiscordID)
		if err != nil {
			log.Printf("[WARN] [EXPORT] ユーザー %s のレート履歴取得に失敗: %v\n", u.Username, err)
			historyRecords = nil
		}

		historyItems := make([]WebRatingHistoryItem, 0, len(historyRecords))
		for _, h := range historyRecords {
			historyItems = append(historyItems, WebRatingHistoryItem{
				ContestID:         h.ContestID,
				ContestTitle:      h.ContestTitle,
				Rank:              h.Rank,
				ParticipantsCount: h.ParticipantsCount,
				Score:             h.Score,
				Performance:       h.Performance,
				OldRating:         h.OldRating,
				NewRating:         h.NewRating,
				Diff:              h.NewRating - h.OldRating,
				RatedAt:           h.RatedAt.Local().Format(time.RFC3339),
			})
		}

		detail := WebUserDetail{
			WebUserSummary: summary,
			UpdatedAt:      nowStr,
			History:        historyItems,
		}
		userFilePath := filepath.Join(usersDir, u.DiscordID+".json")
		if err := writeJSONAtomic(userFilePath, detail); err != nil {
			log.Printf("[ERROR] [EXPORT] ユーザーJSON出力失敗 (%s): %v\n", u.DiscordID, err)
		}
	}

	indexPayload := WebUsersIndex{
		UpdatedAt: nowStr,
		Users:     summaries,
	}
	if err := writeJSONAtomic(filepath.Join(usersDir, "index.json"), indexPayload); err != nil {
		return err
	}

	log.Printf("[INFO] [EXPORT] ユーザープロフィール・レーティング %d名分をフロントエンドへ出力しました。\n", len(summaries))
	return nil
}

// Discordプロフィール同期 + レーティング再計算 + フロントエンド出力を一括実行する
func syncRatingsAndExportUsers(s *discordgo.Session) error {
	if err := syncAllUserProfilesFromDiscord(s); err != nil {
		log.Printf("[WARN] [PROFILE] 一部プロフィールの同期に失敗しました: %v\n", err)
	}
	if err := recalculateAllRatings(); err != nil {
		return err
	}
	return exportUsersToWeb()
}
