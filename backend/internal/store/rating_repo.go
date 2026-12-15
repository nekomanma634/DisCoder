package store

import "discoder/internal/model"

// PendingContestRatingBatch は1コンテスト分のレーティング確定更新内容を表す。
type PendingContestRatingBatch struct {
	ContestID    string
	TouchedUsers []string
	Histories    []model.RatingHistoryInsert
}

// ApplyPendingRatingsTx は未計算コンテストのレーティング結果を単一トランザクションで確定する。
func (s *Store) ApplyPendingRatingsTx(
	batches []PendingContestRatingBatch,
	states map[string]*model.UserRatingState,
) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	for _, b := range batches {
		for _, uid := range b.TouchedUsers {
			st := states[uid]
			if _, err := tx.Exec(
				`UPDATE users SET rating = ?, inner_rating = ?, max_rating = ?, rated_matches = ? WHERE discord_id = ?`,
				st.Rating, st.InnerRating, st.MaxRating, st.RatedMatches, uid,
			); err != nil {
				return err
			}
		}

		for _, h := range b.Histories {
			if _, err := tx.Exec(`
				INSERT OR REPLACE INTO rating_history
					(contest_id, user_id, rank, participants_count, score, performance, old_rating, new_rating, inner_rating, rated_at)
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				h.ContestID, h.UserID, h.Rank, h.ParticipantsCount, h.Score,
				h.Performance, h.OldRating, h.NewRating, h.InnerRating, h.RatedAt,
			); err != nil {
				return err
			}
		}

		if _, err := tx.Exec(`UPDATE contests SET rating_calculated = 1 WHERE id = ?`, b.ContestID); err != nil {
			return err
		}
	}

	return tx.Commit()
}

// ReplaceAllRatingsTx は全ユーザーのレートと履歴をリセットした上で再計算結果を一括保存する。
func (s *Store) ReplaceAllRatingsTx(
	initialInnerRating float64,
	contestIDs []string,
	states map[string]*model.UserRatingState,
	allHistory []model.RatingHistoryInsert,
) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	if _, err := tx.Exec(
		`UPDATE users SET rating = 0, inner_rating = ?, max_rating = 0, rated_matches = 0`,
		initialInnerRating,
	); err != nil {
		return err
	}
	if _, err := tx.Exec(`DELETE FROM rating_history`); err != nil {
		return err
	}

	for userID, st := range states {
		if _, err := tx.Exec(
			`UPDATE users SET rating = ?, inner_rating = ?, max_rating = ?, rated_matches = ? WHERE discord_id = ?`,
			st.Rating, st.InnerRating, st.MaxRating, st.RatedMatches, userID,
		); err != nil {
			return err
		}
	}

	for _, h := range allHistory {
		if _, err := tx.Exec(`
			INSERT INTO rating_history
				(contest_id, user_id, rank, participants_count, score, performance, old_rating, new_rating, inner_rating, rated_at)
			VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			h.ContestID, h.UserID, h.Rank, h.ParticipantsCount, h.Score,
			h.Performance, h.OldRating, h.NewRating, h.InnerRating, h.RatedAt,
		); err != nil {
			return err
		}
	}

	for _, cid := range contestIDs {
		if _, err := tx.Exec(`UPDATE contests SET rating_calculated = 1 WHERE id = ?`, cid); err != nil {
			return err
		}
	}

	return tx.Commit()
}
