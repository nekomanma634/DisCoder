package store

import (
	"database/sql"
	"errors"
	"fmt"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"discoder/internal/model"
)

var (
	ErrInvalidHandle = errors.New("ハンドルネームは2〜20文字（改行・制御文字・@は不可）で指定してください")
	ErrHandleTaken   = errors.New("そのハンドルネームはすでに他のユーザーが使用しています")
)

// ValidateHandle は希望ハンドルネームを正規化・検証する。
func ValidateHandle(raw string) (string, error) {
	handle := strings.TrimSpace(raw)
	runeCount := utf8.RuneCountInString(handle)
	if runeCount < 2 || runeCount > 20 {
		return "", ErrInvalidHandle
	}
	if strings.ContainsAny(handle, "@\r\n\t`") {
		return "", ErrInvalidHandle
	}
	for _, r := range handle {
		if unicode.IsControl(r) {
			return "", ErrInvalidHandle
		}
	}
	return handle, nil
}

// IsHandleTaken は他のユーザーが同じハンドルネーム（大文字小文字無視）を使用しているか確認する。
func (s *Store) IsHandleTaken(handle, excludeDiscordID string) (bool, error) {
	var dummy string
	err := s.db.QueryRow(
		`SELECT discord_id FROM users WHERE LOWER(handle) = LOWER(?) AND discord_id != ?`,
		handle, excludeDiscordID,
	).Scan(&dummy)
	if err == sql.ErrNoRows {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	return true, nil
}

// RegisterUser は公開用 public_id を発行し、希望ハンドルネームで新規登録する。
func (s *Store) RegisterUser(discordID, handle, role string) (string, error) {
	cleanHandle, err := ValidateHandle(handle)
	if err != nil {
		return "", err
	}
	taken, err := s.IsHandleTaken(cleanHandle, discordID)
	if err != nil {
		return "", err
	}
	if taken {
		return "", ErrHandleTaken
	}

	publicID, err := s.generateUniquePublicID()
	if err != nil {
		return "", err
	}

	// 旧 username カラムにも生 Discord 名ではなく handle を入れておく
	_, err = s.db.Exec(
		`INSERT INTO users (discord_id, username, display_name, public_id, handle, role, registered_at)
		 VALUES (?, ?, ?, ?, ?, ?, ?)`,
		discordID, cleanHandle, cleanHandle, publicID, cleanHandle, role, time.Now(),
	)
	if err != nil {
		return "", err
	}
	return publicID, nil
}

// UpdateUserHandle は既存ユーザーの希望ハンドルネームを変更する。
func (s *Store) UpdateUserHandle(discordID, newHandle string) (string, error) {
	cleanHandle, err := ValidateHandle(newHandle)
	if err != nil {
		return "", err
	}
	taken, err := s.IsHandleTaken(cleanHandle, discordID)
	if err != nil {
		return "", err
	}
	if taken {
		return "", ErrHandleTaken
	}

	tx, err := s.db.Begin()
	if err != nil {
		return "", err
	}
	defer tx.Rollback()

	if _, err := tx.Exec(
		`UPDATE users SET handle = ?, username = ?, display_name = ? WHERE discord_id = ?`,
		cleanHandle, cleanHandle, cleanHandle, discordID,
	); err != nil {
		return "", err
	}
	// 参加済みコンテストの ranking.json を次回同期で新ハンドル名へ反映する
	if _, err := tx.Exec(`
		UPDATE contests SET ranking_finalized = 0
		WHERE id IN (SELECT contest_id FROM contest_participants WHERE user_id = ?)
	`, discordID); err != nil {
		return "", err
	}

	if err := tx.Commit(); err != nil {
		return "", err
	}
	return cleanHandle, nil
}

// SetUserHideAvatar はアバター画像の公開有無を切り替える。
func (s *Store) SetUserHideAvatar(discordID string, hide bool) error {
	val := 0
	if hide {
		val = 1
	}
	_, err := s.db.Exec(`UPDATE users SET hide_avatar = ? WHERE discord_id = ?`, val, discordID)
	return err
}

// UpdateUserAvatar は洗浄済みローカルアバターパスと元ハッシュを DB へ保存する。
func (s *Store) UpdateUserAvatar(discordID, sourceHash, avatarFile string) error {
	_, err := s.db.Exec(
		`UPDATE users SET avatar_source_hash = ?, avatar_file = ?, avatar_url = '' WHERE discord_id = ?`,
		sourceHash, avatarFile, discordID,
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

// GetUserByDiscordID は Discord ID からユーザー詳細を取得する（未登録時は nil, nil）。
func (s *Store) GetUserByDiscordID(discordID string) (*model.UserProfileRecord, error) {
	var u model.UserProfileRecord
	var hideInt int
	err := s.db.QueryRow(`
		SELECT discord_id, public_id, handle, avatar_file, avatar_source_hash, hide_avatar,
		       role, rating, inner_rating, max_rating, rated_matches, registered_at
		FROM users
		WHERE discord_id = ?
	`, discordID).Scan(
		&u.DiscordID, &u.PublicID, &u.Handle, &u.AvatarFile, &u.AvatarSourceHash, &hideInt,
		&u.Role, &u.Rating, &u.InnerRating, &u.MaxRating, &u.RatedMatches, &u.RegisteredAt,
	)
	if err == sql.ErrNoRows {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("ユーザー取得失敗: %w", err)
	}
	u.HideAvatar = hideInt == 1
	return &u, nil
}

func (s *Store) GetAllUsers() ([]model.UserProfileRecord, error) {
	rows, err := s.db.Query(`
		SELECT discord_id, public_id, handle, avatar_file, avatar_source_hash, hide_avatar,
		       role, rating, inner_rating, max_rating, rated_matches, registered_at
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
		var hideInt int
		if err := rows.Scan(
			&u.DiscordID, &u.PublicID, &u.Handle, &u.AvatarFile, &u.AvatarSourceHash, &hideInt,
			&u.Role, &u.Rating, &u.InnerRating, &u.MaxRating, &u.RatedMatches, &u.RegisteredAt,
		); err != nil {
			return nil, err
		}
		u.HideAvatar = hideInt == 1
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
