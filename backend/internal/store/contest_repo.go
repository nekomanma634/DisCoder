package store

import (
	"os"
	"path/filepath"
	"time"

	"discoder/internal/model"
)

func (s *Store) RegisterContest(id, title string, startTime, endTime time.Time) error {
	_, err := s.db.Exec(
		`INSERT INTO contests (id, title, start_time, end_time, created_at) VALUES (?, ?, ?, ?, ?)`,
		id, title, startTime, endTime, time.Now(),
	)
	return err
}

func (s *Store) IsContestExists(id string) bool {
	var dummy string
	return s.db.QueryRow("SELECT id FROM contests WHERE id = ?", id).Scan(&dummy) == nil
}

func (s *Store) GetContestTimes(contestID string) (time.Time, time.Time, error) {
	var startTime, endTime time.Time
	err := s.db.QueryRow("SELECT start_time, end_time FROM contests WHERE id = ?", contestID).Scan(&startTime, &endTime)
	return startTime, endTime, err
}

func (s *Store) JoinContest(contestID, userID string, joinedAfterEnd bool) error {
	flag := 0
	if joinedAfterEnd {
		flag = 1
	}
	_, err := s.db.Exec(
		`INSERT INTO contest_participants (contest_id, user_id, score, upsolve_score, joined_after_end, joined_at) VALUES (?, ?, 0, 0, ?, ?)`,
		contestID, userID, flag, time.Now(),
	)
	return err
}

func (s *Store) IsUserJoinedContest(contestID, userID string) bool {
	var dummy string
	return s.db.QueryRow(
		"SELECT user_id FROM contest_participants WHERE contest_id = ? AND user_id = ?",
		contestID, userID,
	).Scan(&dummy) == nil
}

func (s *Store) GetAllContestIDs() ([]string, error) {
	rows, err := s.db.Query("SELECT id FROM contests ORDER BY start_time DESC")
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

func (s *Store) GetUnfinalizedContests() ([]model.ContestExportTarget, error) {
	rows, err := s.db.Query("SELECT id, end_time FROM contests WHERE ranking_finalized = 0 ORDER BY start_time DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var targets []model.ContestExportTarget
	for rows.Next() {
		var c model.ContestExportTarget
		if err := rows.Scan(&c.ID, &c.EndTime); err != nil {
			return nil, err
		}
		targets = append(targets, c)
	}
	return targets, nil
}

func (s *Store) SetContestRankingFinalized(contestID string, finalized bool) error {
	val := 0
	if finalized {
		val = 1
	}
	_, err := s.db.Exec("UPDATE contests SET ranking_finalized = ? WHERE id = ?", val, contestID)
	return err
}

func (s *Store) GetContestType(contestID string) string {
	var cType string
	if err := s.db.QueryRow("SELECT contest_type FROM contests WHERE id = ?", contestID).Scan(&cType); err == nil && cType == "heuristic" {
		return "heuristic"
	}

	// 配下にヒューリスティック問題または提出履歴があれば自動補正
	isHeuristic := false
	problemsDir := filepath.Join("contests", contestID, "problems")
	if entries, err := os.ReadDir(problemsDir); err == nil {
		for _, e := range entries {
			if e.IsDir() && LoadProblemHeuristicConfig(contestID, e.Name()).ProblemType == "heuristic" {
				isHeuristic = true
				break
			}
		}
	}
	if !isHeuristic {
		var cnt int
		if err := s.db.QueryRow("SELECT COUNT(*) FROM heuristic_submissions WHERE contest_id = ?", contestID).Scan(&cnt); err == nil && cnt > 0 {
			isHeuristic = true
		}
	}

	if isHeuristic {
		_, _ = s.db.Exec("UPDATE contests SET contest_type = 'heuristic' WHERE id = ?", contestID)
		return "heuristic"
	}
	return "algorithm"
}

func (s *Store) SetContestType(contestID, contestType string) error {
	if contestType != "heuristic" {
		contestType = "algorithm"
	}
	_, err := s.db.Exec("UPDATE contests SET contest_type = ? WHERE id = ?", contestType, contestID)
	return err
}

func (s *Store) GetHeuristicContestScoreMode(contestID string) string {
	problemsDir := filepath.Join("contests", contestID, "problems")
	if entries, err := os.ReadDir(problemsDir); err == nil {
		for _, e := range entries {
			if e.IsDir() {
				cfg := LoadProblemHeuristicConfig(contestID, e.Name())
				if cfg.ScoreMode != "" {
					return cfg.ScoreMode
				}
			}
		}
	}
	return "absolute_max"
}

func (s *Store) GetFinishedContestsChronological() ([]model.ContestBasicInfo, error) {
	return s.queryFinishedContests(`
		SELECT id, title, start_time, end_time
		FROM contests
		ORDER BY end_time ASC, start_time ASC
	`)
}

func (s *Store) GetUnratedFinishedContests() ([]model.ContestBasicInfo, error) {
	return s.queryFinishedContests(`
		SELECT id, title, start_time, end_time
		FROM contests
		WHERE rating_calculated = 0
		ORDER BY end_time ASC, start_time ASC
	`)
}

func (s *Store) queryFinishedContests(query string) ([]model.ContestBasicInfo, error) {
	rows, err := s.db.Query(query)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	now := time.Now()
	var list []model.ContestBasicInfo
	for rows.Next() {
		var c model.ContestBasicInfo
		if err := rows.Scan(&c.ID, &c.Title, &c.StartTime, &c.EndTime); err != nil {
			return nil, err
		}
		if now.After(c.EndTime) {
			list = append(list, c)
		}
	}
	return list, nil
}

// AddScoreIfFirstAC は初 AC 時に本番スコアまたは Upsolve スコアを加算し、AC 記録を保存する。
func (s *Store) AddScoreIfFirstAC(userID, problemID, contestID string, isUpsolve bool, submittedAt time.Time) (bool, int, error) {
	if contestID == "" {
		return false, 0, nil
	}

	var dummy string
	if err := s.db.QueryRow(
		"SELECT user_id FROM ac_records WHERE user_id = ? AND problem_id = ? AND contest_id = ?",
		userID, problemID, contestID,
	).Scan(&dummy); err == nil {
		return false, 0, nil
	}

	var score int
	if err := s.db.QueryRow("SELECT score FROM problems WHERE name = ?", problemID).Scan(&score); err != nil {
		score = 100
	}

	tx, err := s.db.Begin()
	if err != nil {
		return false, 0, err
	}
	defer tx.Rollback()

	if isUpsolve {
		_, err = tx.Exec(`
			INSERT INTO contest_participants (contest_id, user_id, score, upsolve_score, joined_after_end, joined_at)
			VALUES (?, ?, 0, ?, 1, ?)
			ON CONFLICT(contest_id, user_id) DO UPDATE SET upsolve_score = upsolve_score + excluded.upsolve_score
		`, contestID, userID, score, submittedAt)
	} else {
		_, err = tx.Exec(
			"UPDATE contest_participants SET score = score + ? WHERE contest_id = ? AND user_id = ?",
			score, contestID, userID,
		)
	}
	if err != nil {
		return false, 0, err
	}

	upsolveFlag := 0
	if isUpsolve {
		upsolveFlag = 1
	}
	if _, err := tx.Exec(
		"INSERT INTO ac_records (user_id, problem_id, contest_id, ac_time, is_upsolve) VALUES (?, ?, ?, ?, ?)",
		userID, problemID, contestID, submittedAt, upsolveFlag,
	); err != nil {
		return false, 0, err
	}

	if _, err := tx.Exec("UPDATE contests SET ranking_finalized = 0 WHERE id = ?", contestID); err != nil {
		return false, 0, err
	}

	if err := tx.Commit(); err != nil {
		return false, 0, err
	}
	return true, score, nil
}

// DeleteContest はコンテストと紐づく参加者・AC・ヒューリスティック提出・レート履歴をトランザクションで一括削除する。
// 削除前にレート履歴が存在した（または計算済みだった）場合は hadRating=true を返す。
func (s *Store) DeleteContest(contestID string) (hadRating bool, err error) {
	var calcFlag, histCount int
	_ = s.db.QueryRow("SELECT rating_calculated FROM contests WHERE id = ?", contestID).Scan(&calcFlag)
	_ = s.db.QueryRow("SELECT COUNT(*) FROM rating_history WHERE contest_id = ?", contestID).Scan(&histCount)
	hadRating = calcFlag == 1 || histCount > 0

	tx, err := s.db.Begin()
	if err != nil {
		return false, err
	}
	defer tx.Rollback()

	queries := []string{
		"DELETE FROM rating_history WHERE contest_id = ?",
		"DELETE FROM heuristic_submissions WHERE contest_id = ?",
		"DELETE FROM ac_records WHERE contest_id = ?",
		"DELETE FROM contest_participants WHERE contest_id = ?",
		"DELETE FROM contests WHERE id = ?",
	}
	for _, q := range queries {
		if _, err := tx.Exec(q, contestID); err != nil {
			return false, err
		}
	}

	if err := tx.Commit(); err != nil {
		return false, err
	}
	return hadRating, nil
}
