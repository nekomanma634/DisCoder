package exporter

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sync"
	"time"

	"discoder/internal/config"
	"discoder/internal/fsutil"
	"discoder/internal/model"
	"discoder/internal/rating"
	"discoder/internal/store"
)

// Exporter はフロントエンド向けの静的 JSON / Markdown 出力を担当する。
type Exporter struct {
	store          *store.Store
	cfg            *config.Config
	announcementMu sync.Mutex
	unlockMu       sync.Mutex
	unlockTimers   map[string]*time.Timer
}

func New(st *store.Store, cfg *config.Config) *Exporter {
	return &Exporter{
		store: st,
		cfg:   cfg,
	}
}

// ExportSupportedLanguages は languages.json を frontend/public/languages.json へ同期する。
func (e *Exporter) ExportSupportedLanguages() error {
	raw, err := os.ReadFile(e.cfg.LanguagesPath)
	if err != nil {
		return fmt.Errorf("%s の読み込みに失敗しました: %w", e.cfg.LanguagesPath, err)
	}
	if !json.Valid(raw) {
		return fmt.Errorf("%s のJSON形式が不正です", e.cfg.LanguagesPath)
	}

	if err := os.MkdirAll(e.cfg.FrontendPublicDir, os.ModePerm); err != nil {
		return err
	}

	dstPath := filepath.Join(e.cfg.FrontendPublicDir, "languages.json")
	if err := fsutil.WriteBytesAtomic(dstPath, raw, 0644); err != nil {
		return err
	}

	log.Println("[INFO] [EXPORT] languages.json をフロントエンドへ同期しました。")
	return nil
}

// ExportUsers は全ユーザーのレーティング・プロフィール・履歴を frontend/public/users/ へ出力する。
func (e *Exporter) ExportUsers() error {
	users, err := e.store.GetAllUsers()
	if err != nil {
		return err
	}
	acCounts, err := e.store.GetUserTotalACCounts()
	if err != nil {
		return err
	}

	usersDir := filepath.Join(e.cfg.FrontendPublicDir, "users")
	if err := os.MkdirAll(usersDir, os.ModePerm); err != nil {
		return err
	}

	nowStr := time.Now().Local().Format(time.RFC3339)
	summaries := make([]model.WebUserSummary, 0, len(users))
	validUserFiles := map[string]bool{"index.json": true}
	validAvatarFiles := make(map[string]bool)

	for _, u := range users {
		if u.PublicID == "" {
			continue
		}
		handle := u.Handle
		if handle == "" {
			handle = "player_" + u.PublicID[:min(6, len(u.PublicID))]
		}
		avatarURL := ""
		if !u.HideAvatar && u.AvatarFile != "" {
			avatarURL = u.AvatarFile
			validAvatarFiles[u.PublicID+".png"] = true
		}

		tier := rating.GetColorTier(u.Rating, u.RatedMatches)
		summary := model.WebUserSummary{
			ID:           u.PublicID,
			Handle:       handle,
			AvatarURL:    avatarURL,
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

		historyRecords, err := e.store.GetUserRatingHistory(u.DiscordID)
		if err != nil {
			log.Printf("[WARN] [EXPORT] ユーザー %s のレート履歴取得に失敗: %v\n", u.PublicID, err)
			historyRecords = nil
		}

		historyItems := make([]model.WebRatingHistoryItem, 0, len(historyRecords))
		for _, h := range historyRecords {
			historyItems = append(historyItems, model.WebRatingHistoryItem{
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

		detail := model.WebUserDetail{
			WebUserSummary: summary,
			UpdatedAt:      nowStr,
			History:        historyItems,
		}
		fileName := u.PublicID + ".json"
		validUserFiles[fileName] = true
		if err := fsutil.WriteJSONAtomic(filepath.Join(usersDir, fileName), detail); err != nil {
			log.Printf("[ERROR] [EXPORT] ユーザーJSON出力失敗 (%s): %v\n", u.PublicID, err)
		}
	}

	indexPayload := model.WebUsersIndex{
		UpdatedAt: nowStr,
		Users:     summaries,
	}
	if err := fsutil.WriteJSONAtomic(filepath.Join(usersDir, "index.json"), indexPayload); err != nil {
		return err
	}

	// 旧 {discord_id}.json や不要ファイルを掃除する
	if entries, err := os.ReadDir(usersDir); err == nil {
		for _, entry := range entries {
			if !entry.IsDir() && !validUserFiles[entry.Name()] {
				_ = os.Remove(filepath.Join(usersDir, entry.Name()))
			}
		}
	}

	// 非表示・未登録となった孤立アバター PNG を掃除する
	avatarsDir := filepath.Join(e.cfg.FrontendPublicDir, "avatars")
	if entries, err := os.ReadDir(avatarsDir); err == nil {
		for _, entry := range entries {
			if !entry.IsDir() && !validAvatarFiles[entry.Name()] {
				_ = os.Remove(filepath.Join(avatarsDir, entry.Name()))
			}
		}
	}

	log.Printf("[INFO] [EXPORT] ユーザー公開データ %d名分をフロントエンドへ出力しました。\n", len(summaries))
	return nil
}
