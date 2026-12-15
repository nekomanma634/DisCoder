package store

import (
	"database/sql"
	"time"

	"discoder/internal/model"
)

func (s *Store) RegisterUser(discordID, username, role string) error {
	_, err := s.db.Exec(
		`INSERT INTO users (discord_id, username, role, registered_at) VALUES (?, ?, ?, ?)`,
		discordID, username, role, time.Now(),
	)
	return err
}

// GetUserRole は (role, isRegistered, error) を返す。
func (s *Store) GetUserRole(discordID string) (string, bool, error) {
	var role string
	err := s.db.QueryRow("SELECT role FROM users WHERE discord_id = ?", discordID).Scan(&role)
	if err != nil {
		if err == sql.ErrNoRows {
			return "", false, nil
		}
		return "", false, err
	}
	return role, true, nil
}

func (s *Store) UpdateUserRole(discordID, newRole string) error {
	_, err := s.db.Exec("UPDATE users SET role = ? WHERE discord_id = ?", newRole, discordID)
	return err
}

func (s *Store) UpdateUserDiscordProfile(discordID, username, displayName, avatarURL string) error {
	_, err := s.db.Exec(
		`UPDATE users SET username = ?, display_name = ?, avatar_url = ? WHERE discord_id = ?`,
		username, displayName, avatarURL, discordID,
	)
	return err
}

func (s *Store) GetAllUsers() ([]model.UserProfileRecord, error) {
	rows, err := s.db.Query(`
		SELECT discord_id, username, display_name, avatar_url, role, rating, inner_rating, max_rating, rated_matches, registered_at
		FROM users
		ORDER BY rating DESC, max_rating DESC, registered_at ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var users []model.UserProfileRecord
	for rows.Next() {
		var u model.UserProfileRecord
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

func (s *Store) GetUserTotalACCounts() (map[string]int, error) {
	rows, err := s.db.Query(`SELECT user_id, COUNT(*) FROM ac_records GROUP BY user_id`)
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

func (s *Store) GetUserRatingHistory(userID string) ([]model.RatingHistoryRecord, error) {
	rows, err := s.db.Query(`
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

	var history []model.RatingHistoryRecord
	for rows.Next() {
		var h model.RatingHistoryRecord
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
