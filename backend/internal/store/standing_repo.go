package store

import (
	"encoding/json"
	"math"
	"sort"
	"time"

	"discoder/internal/fsutil"
	"discoder/internal/model"
)

type heuristicAggregated struct {
	participants []model.ContestParticipant
	acRecords    map[string]map[string]model.ContestACRecord
}

// GetContestRanking はコンテストの順位表を取得する（Algorithm / Heuristic 両対応）。
func (s *Store) GetContestRanking(contestID string, includeUpsolve bool) ([]model.ContestParticipant, error) {
	if s.GetContestType(contestID) == "heuristic" {
		agg, err := s.computeHeuristicStandings(contestID, includeUpsolve)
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
				u.public_id,
				CASE WHEN u.handle != '' THEN u.handle ELSE 'player' END,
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
			GROUP BY cp.user_id, u.public_id, u.handle, cp.score, cp.joined_at, cp.joined_after_end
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
				u.public_id,
				CASE WHEN u.handle != '' THEN u.handle ELSE 'player' END,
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
			GROUP BY cp.user_id, u.public_id, u.handle, cp.score, cp.upsolve_score, cp.joined_at, cp.joined_after_end
			ORDER BY
				(cp.score + cp.upsolve_score) DESC,
				CASE WHEN MAX(ar.ac_time) IS NULL THEN 1 ELSE 0 END ASC,
				MAX(ar.ac_time) ASC,
				cp.joined_at ASC
		`
	}

	rows, err := s.db.Query(query, contestID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var participants []model.ContestParticipant
	for rows.Next() {
		var p model.ContestParticipant
		var lastACStr *string
		var joinedAfterEndInt int

		if err := rows.Scan(&p.UserID, &p.PublicID, &p.Handle, &p.Score, &p.JoinedAt, &lastACStr, &joinedAfterEndInt); err != nil {
			return nil, err
		}
		p.JoinedAfterEnd = joinedAfterEndInt == 1

		if lastACStr != nil {
			if parsedTime, ok := fsutil.ParseSQLiteTime(*lastACStr); ok {
				p.LastAC = &parsedTime
			}
		}

		participants = append(participants, p)
	}
	return participants, nil
}

// GetContestACRecords は指定コンテストの問題別 AC / 採点記録を取得する。
func (s *Store) GetContestACRecords(contestID string, officialOnly bool) (map[string]map[string]model.ContestACRecord, error) {
	if s.GetContestType(contestID) == "heuristic" {
		agg, err := s.computeHeuristicStandings(contestID, !officialOnly)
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

	rows, err := s.db.Query(query, contestID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	records := make(map[string]map[string]model.ContestACRecord)
	for rows.Next() {
		var userID, problemID, acTimeStr string
		var score, isUpsolveInt int
		if err := rows.Scan(&userID, &problemID, &score, &acTimeStr, &isUpsolveInt); err != nil {
			return nil, err
		}

		acTime, ok := fsutil.ParseSQLiteTime(acTimeStr)
		if !ok {
			continue
		}

		if records[userID] == nil {
			records[userID] = make(map[string]model.ContestACRecord)
		}
		records[userID][problemID] = model.ContestACRecord{
			ProblemID: problemID,
			Score:     score,
			ACTime:    acTime,
			IsUpsolve: isUpsolveInt == 1,
		}
	}
	return records, nil
}

// RecordHeuristicSubmission はヒューリスティックの有効提出を DB へ記録する。
func (s *Store) RecordHeuristicSubmission(
	userID, problemID, contestID string,
	totalRawScore float64,
	caseScores map[string]float64,
	isUpsolve bool,
	submittedAt time.Time,
) (bestUpdated bool, prevBest float64, err error) {
	if contestID == "" {
		return false, 0, nil
	}

	upsolveFlag := 0
	if isUpsolve {
		upsolveFlag = 1
	}

	var prevPtr *float64
	_ = s.db.QueryRow(`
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

	tx, err := s.db.Begin()
	if err != nil {
		return false, 0, err
	}
	defer tx.Rollback()

	if isUpsolve {
		if _, err := tx.Exec(`
			INSERT INTO contest_participants (contest_id, user_id, score, upsolve_score, joined_after_end, joined_at)
			VALUES (?, ?, 0, 0, 1, ?)
			ON CONFLICT(contest_id, user_id) DO NOTHING
		`, contestID, userID, submittedAt); err != nil {
			return false, 0, err
		}
	}

	if _, err := tx.Exec(`
		INSERT INTO heuristic_submissions
			(contest_id, problem_id, user_id, total_raw_score, case_scores_json, is_upsolve, submitted_at)
		VALUES (?, ?, ?, ?, ?, ?, ?)
	`, contestID, problemID, userID, totalRawScore, string(caseJSON), upsolveFlag, submittedAt); err != nil {
		return false, 0, err
	}

	_, _ = tx.Exec(`
		INSERT OR IGNORE INTO ac_records (user_id, problem_id, contest_id, ac_time, is_upsolve)
		VALUES (?, ?, ?, ?, ?)
	`, userID, problemID, contestID, submittedAt, upsolveFlag)

	if _, err := tx.Exec("UPDATE contests SET ranking_finalized = 0 WHERE id = ?", contestID); err != nil {
		return false, 0, err
	}

	if err := tx.Commit(); err != nil {
		return false, 0, err
	}
	return bestUpdated, prevBest, nil
}

func (s *Store) computeHeuristicStandings(contestID string, includeUpsolve bool) (*heuristicAggregated, error) {
	pQuery := `
		SELECT cp.user_id, u.public_id, CASE WHEN u.handle != '' THEN u.handle ELSE 'player' END, cp.joined_at, cp.joined_after_end
		FROM contest_participants cp
		JOIN users u ON cp.user_id = u.discord_id
		WHERE cp.contest_id = ?
	`
	if !includeUpsolve {
		pQuery += " AND cp.joined_after_end = 0"
	}

	pRows, err := s.db.Query(pQuery, contestID)
	if err != nil {
		return nil, err
	}
	defer pRows.Close()

	pMap := make(map[string]*model.ContestParticipant)
	for pRows.Next() {
		var p model.ContestParticipant
		var joinedAfterInt int
		if err := pRows.Scan(&p.UserID, &p.PublicID, &p.Handle, &p.JoinedAt, &joinedAfterInt); err != nil {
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

	sRows, err := s.db.Query(sQuery, contestID)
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
	probConfigs := make(map[string]model.HeuristicConfigMeta)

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

		subTime, ok := fsutil.ParseSQLiteTime(subTimeStr)
		if !ok {
			subTime = time.Now()
		}

		cfg, exists := probConfigs[probID]
		if !exists {
			cfg = LoadProblemHeuristicConfig(contestID, probID)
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

	acRecords := make(map[string]map[string]model.ContestACRecord)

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
			finalScore := computeHeuristicScore(cfg.ScoreMode, cfg.RelativeScale, snap.rawScore, snap.caseScores, caseBest)

			p := pMap[userID]
			p.Score += finalScore
			tCopy := snap.submittedAt
			if p.LastAC == nil || tCopy.After(*p.LastAC) {
				p.LastAC = &tCopy
			}

			if acRecords[userID] == nil {
				acRecords[userID] = make(map[string]model.ContestACRecord)
			}
			rawCopy := snap.rawScore
			acRecords[userID][probID] = model.ContestACRecord{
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

	result := make([]model.ContestParticipant, 0, len(pMap))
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

func computeHeuristicScore(
	scoreMode string,
	relativeScale int64,
	rawScore float64,
	caseScores map[string]float64,
	caseBest map[string]float64,
) int {
	switch scoreMode {
	case "relative_max":
		var sum int64
		for cName, val := range caseScores {
			best := caseBest[cName]
			if best > 0 && val > 0 {
				sum += int64(math.Round(float64(relativeScale) * (val / best)))
			}
		}
		return int(sum)
	case "relative_min":
		var sum int64
		for cName, val := range caseScores {
			best := caseBest[cName]
			if best > 0 && val > 0 {
				sum += int64(math.Round(float64(relativeScale) * (best / val)))
			}
		}
		return int(sum)
	default:
		return int(math.Round(rawScore))
	}
}
