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

	for _, u := range users {
		displayName := u.DisplayName
		if displayName == "" {
			displayName = u.Username
		}
		tier := rating.GetColorTier(u.Rating, u.RatedMatches)

		summary := model.WebUserSummary{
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

		historyRecords, err := e.store.GetUserRatingHistory(u.DiscordID)
		if err != nil {
			log.Printf("[WARN] [EXPORT] ユーザー %s のレート履歴取得に失敗: %v\n", u.Username, err)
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
		userFilePath := filepath.Join(usersDir, u.DiscordID+".json")
		if err := fsutil.WriteJSONAtomic(userFilePath, detail); err != nil {
			log.Printf("[ERROR] [EXPORT] ユーザーJSON出力失敗 (%s): %v\n", u.DiscordID, err)
		}
	}

	indexPayload := model.WebUsersIndex{
		UpdatedAt: nowStr,
		Users:     summaries,
	}
	if err := fsutil.WriteJSONAtomic(filepath.Join(usersDir, "index.json"), indexPayload); err != nil {
		return err
	}

	log.Printf("[INFO] [EXPORT] ユーザープロフィール・レーティング %d名分をフロントエンドへ出力しました。\n", len(summaries))
	return nil
}
