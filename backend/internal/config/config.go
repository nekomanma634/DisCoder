package config

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"discoder/internal/model"
)

// GitSyncConfig は GitHub / GitHub Pages 自動同期の設定を保持する。
type GitSyncConfig struct {
	Enabled       bool
	Interval      time.Duration
	RepoDir       string
	FrontendDir   string
	Remote        string
	Branch        string
	DeployGhPages bool
}

// Config はアプリケーション全体の設定を保持する。
type Config struct {
	DiscordToken          string
	OwnerID               string
	WorkerCount           int
	RankingUpdateInterval time.Duration
	RankingUpdateEnabled  bool
	AnnouncementChannelID string
	DBPath                string
	LanguagesPath         string
	FrontendPublicDir     string
	SandboxContainerName  string
	Languages             map[string]model.LangConfig
	GitSync               GitSyncConfig
}

// LoadFromEnv は環境変数と languages.json から設定を読み込む。
func LoadFromEnv() (*Config, error) {
	token := strings.TrimSpace(os.Getenv("DISCORD_TOKEN"))
	if token == "" {
		return nil, fmt.Errorf("DISCORD_TOKEN が設定されていません")
	}

	languagesPath := "languages.json"
	langs, err := LoadLanguages(languagesPath)
	if err != nil {
		return nil, err
	}

	workerCount := 2
	if countStr := strings.TrimSpace(os.Getenv("WORKER_COUNT")); countStr != "" {
		if count, err := strconv.Atoi(countStr); err == nil && count > 0 {
			workerCount = count
		} else {
			log.Printf("[WARN] WORKER_COUNT の値 '%s' が不正です。デフォルトの %d を使用します。\n", countStr, workerCount)
		}
	}

	rankInterval, rankEnabled := ParseRankingUpdateInterval(os.Getenv("RANKING_UPDATE_INTERVAL"))

	gitEnabledStr := strings.TrimSpace(os.Getenv("AUTO_GIT_PUSH"))
	gitEnabled := strings.EqualFold(gitEnabledStr, "true") || gitEnabledStr == "1"

	return &Config{
		DiscordToken:          token,
		OwnerID:               strings.TrimSpace(os.Getenv("OWNER_ID")),
		WorkerCount:           workerCount,
		RankingUpdateInterval: rankInterval,
		RankingUpdateEnabled:  rankEnabled,
		AnnouncementChannelID: strings.TrimSpace(os.Getenv("ANNOUNCEMENT_CHANNEL_ID")),
		DBPath:                "./discoder.db",
		LanguagesPath:         languagesPath,
		FrontendPublicDir:     filepath.Join("..", "frontend", "public"),
		SandboxContainerName:  "discoder-sandbox",
		Languages:             langs,
		GitSync: GitSyncConfig{
			Enabled:  gitEnabled,
			Interval: ParseSyncInterval(os.Getenv("AUTO_GIT_PUSH_INTERVAL"), 60*time.Second),
			RepoDir:  strings.TrimSpace(os.Getenv("GIT_REPO_DIR")),
			Remote:   strings.TrimSpace(os.Getenv("GIT_REMOTE")),
			Branch:   strings.TrimSpace(os.Getenv("GIT_BRANCH")),
		},
	}, nil
}

// LoadLanguages は languages.json を読み込んでマップへデコードする。
func LoadLanguages(path string) (map[string]model.LangConfig, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("%s の読み込みに失敗しました: %w", path, err)
	}

	var langs map[string]model.LangConfig
	if err := json.Unmarshal(data, &langs); err != nil {
		return nil, fmt.Errorf("%s のフォーマットが不正です: %w", path, err)
	}

	log.Printf("%d 個の言語設定 (%s) をロードしました。\n", len(langs), path)
	return langs, nil
}

// GetRequiredPackages はサンドボックスへ導入すべきパッケージと確認コマンド一覧を返す。
func GetRequiredPackages(langs map[string]model.LangConfig) (pkgs []string, cmds []string) {
	pkgSet := make(map[string]bool)
	for _, cfg := range langs {
		if cfg.Package != "" && !pkgSet[cfg.Package] {
			pkgSet[cfg.Package] = true
			pkgs = append(pkgs, cfg.Package)
			cmds = append(cmds, cfg.CheckCmd)
		}
	}
	if !pkgSet["gcc"] {
		pkgSet["gcc"] = true
		pkgs = append(pkgs, "gcc")
		cmds = append(cmds, "gcc")
	}
	return pkgs, cmds
}

// ParseRankingUpdateInterval は RANKING_UPDATE_INTERVAL を解釈する。
func ParseRankingUpdateInterval(raw string) (time.Duration, bool) {
	s := strings.TrimSpace(raw)
	if s == "" {
		return 10 * time.Minute, true
	}
	if s == "0" || strings.EqualFold(s, "off") || strings.EqualFold(s, "false") {
		return 0, false
	}
	if d, err := time.ParseDuration(s); err == nil && d > 0 {
		return d, true
	}
	if mins, err := strconv.Atoi(s); err == nil && mins > 0 {
		return time.Duration(mins) * time.Minute, true
	}
	log.Printf("[WARN] [SCHEDULER] RANKING_UPDATE_INTERVAL の値 '%s' が不正です。デフォルトの 10m を使用します。\n", s)
	return 10 * time.Minute, true
}

// ParseSyncInterval は AUTO_GIT_PUSH_INTERVAL を解釈する（最小 10 秒）。
func ParseSyncInterval(raw string, fallback time.Duration) time.Duration {
	s := strings.TrimSpace(raw)
	if s == "" {
		return fallback
	}
	if sec, err := strconv.Atoi(s); err == nil {
		if sec < 10 {
			return 10 * time.Second
		}
		return time.Duration(sec) * time.Second
	}
	if d, err := time.ParseDuration(s); err == nil {
		if d < 10*time.Second {
			return 10 * time.Second
		}
		return d
	}
	log.Printf("[WARN] [GIT-SYNC] AUTO_GIT_PUSH_INTERVAL '%s' が不正なためデフォルト (%v) を使用します\n", s, fallback)
	return fallback
}
