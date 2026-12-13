package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

type gitSyncConfig struct {
	Enabled       bool
	Interval      time.Duration
	RepoDir       string
	FrontendDir   string
	Remote        string
	Branch        string
	DeployGhPages bool
}

var (
	gitSyncMu     sync.Mutex
	deployPending bool
)

// .env の設定を読み込み、有効ならバックグラウンドで GitHub / GitHub Pages 自動更新を開始する
func initAutoGitPush() {
	enabledStr := strings.TrimSpace(os.Getenv("AUTO_GIT_PUSH"))
	if !strings.EqualFold(enabledStr, "true") && enabledStr != "1" {
		log.Println("[INFO] [GIT-SYNC] 自動GitHub同期は無効です (AUTO_GIT_PUSH=true で有効化)")
		return
	}

	interval := parseSyncInterval(os.Getenv("AUTO_GIT_PUSH_INTERVAL"), 60*time.Second)

	repoDir := strings.TrimSpace(os.Getenv("GIT_REPO_DIR"))
	if repoDir == "" {
		if detected, err := runCmdOutput(".", "git", "rev-parse", "--show-toplevel"); err == nil && detected != "" {
			repoDir = detected
		} else {
			repoDir = ".."
		}
	}

	remote := strings.TrimSpace(os.Getenv("GIT_REMOTE"))
	if remote == "" {
		remote = "origin"
	}

	branch := strings.TrimSpace(os.Getenv("GIT_BRANCH"))
	if branch == "" {
		if detected, err := runCmdOutput(repoDir, "git", "rev-parse", "--abbrev-ref", "HEAD"); err == nil && detected != "" && detected != "HEAD" {
			branch = detected
		} else {
			branch = "main"
		}
	}

	frontendDir := filepath.Join(repoDir, "frontend")
	if _, err := os.Stat(frontendDir); err != nil {
		if _, err2 := os.Stat(filepath.Join("..", "frontend")); err2 == nil {
			frontendDir = filepath.Join("..", "frontend")
		}
	}

	deployOpt := strings.TrimSpace(os.Getenv("AUTO_DEPLOY_GH_PAGES"))
	deployGhPages := (deployOpt == "" || strings.EqualFold(deployOpt, "true") || deployOpt == "1") &&
		hasNpmDeployScript(frontendDir)

	cfg := gitSyncConfig{
		Enabled:       true,
		Interval:      interval,
		RepoDir:       repoDir,
		FrontendDir:   frontendDir,
		Remote:        remote,
		Branch:        branch,
		DeployGhPages: deployGhPages,
	}

	log.Printf("[INFO] [GIT-SYNC] 自動GitHub同期を開始しました (間隔: %v, リモート: %s/%s, gh-pages自動デプロイ: %v)\n",
		cfg.Interval, cfg.Remote, cfg.Branch, cfg.DeployGhPages)

	go autoGitSyncLoop(cfg)
}

func parseSyncInterval(raw string, fallback time.Duration) time.Duration {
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

func hasNpmDeployScript(frontendDir string) bool {
	pkgPath := filepath.Join(frontendDir, "package.json")
	data, err := os.ReadFile(pkgPath)
	if err != nil {
		return false
	}
	var pkg struct {
		Scripts map[string]string `json:"scripts"`
	}
	if err := json.Unmarshal(data, &pkg); err != nil {
		return false
	}
	_, ok := pkg.Scripts["deploy"]
	return ok
}

func autoGitSyncLoop(cfg gitSyncConfig) {
	// 起動直後の初期エクスポート完了を少し待ってから初回チェック
	time.Sleep(5 * time.Second)
	runAutoGitSyncOnce(cfg)

	ticker := time.NewTicker(cfg.Interval)
	defer ticker.Stop()

	for range ticker.C {
		runAutoGitSyncOnce(cfg)
	}
}

func runAutoGitSyncOnce(cfg gitSyncConfig) {
	if !gitSyncMu.TryLock() {
		return
	}
	defer gitSyncMu.Unlock()

	statusOut, err := runCmdOutput(cfg.RepoDir, "git", "status", "--porcelain")
	if err != nil {
		log.Printf("[ERROR] [GIT-SYNC] git status 失敗: %v\n", err)
		return
	}

	committedNewChanges := false

	if statusOut != "" {
		if _, err := runCmdOutput(cfg.RepoDir, "git", "add", "-A"); err != nil {
			log.Printf("[ERROR] [GIT-SYNC] git add 失敗: %v\n", err)
			return
		}

		// 機密ファイル・SQLite DB が誤ってステージングされないよう安全のため除外
		_, _ = runCmdOutput(cfg.RepoDir, "git", "reset", "--",
			".env", "backend/.env", "discoder-backend/.env",
			"discoder.db", "backend/discoder.db", "discoder-backend/discoder.db",
		)

		// ステージされた差分が本当に残っているか確認
		if err := runCmdCheck(cfg.RepoDir, "git", "diff", "--cached", "--quiet"); err != nil {
			commitMsg := fmt.Sprintf("chore(auto): update contest & ranking data (%s)", time.Now().Local().Format("2006-01-02 15:04:05"))
			if _, err := runCmdOutput(cfg.RepoDir, "git", "commit", "-m", commitMsg); err != nil {
				log.Printf("[ERROR] [GIT-SYNC] git commit 失敗: %v\n", err)
				return
			}
			committedNewChanges = true
		}
	}

	// 未プッシュのコミットがあるか確認（前回の push 失敗時のリトライも兼ねる）
	unpushedCount := 0
	if countStr, err := runCmdOutput(cfg.RepoDir, "git", "rev-list", "--count", fmt.Sprintf("%s/%s..HEAD", cfg.Remote, cfg.Branch)); err == nil {
		unpushedCount, _ = strconv.Atoi(countStr)
	} else if committedNewChanges {
		unpushedCount = 1
	}

	if unpushedCount > 0 {
		if _, err := runCmdOutput(cfg.RepoDir, "git", "push", cfg.Remote, cfg.Branch); err != nil {
			log.Printf("[ERROR] [GIT-SYNC] git push 失敗 (%s/%s): %v\n", cfg.Remote, cfg.Branch, err)
			return
		}
		log.Printf("[INFO] [GIT-SYNC] GitHub へ自動 push しました (%s/%s, %d コミット)\n", cfg.Remote, cfg.Branch, unpushedCount)
		if cfg.DeployGhPages {
			deployPending = true
		}
	}

	if cfg.DeployGhPages && deployPending {
		npmBin := "npm"
		if runtime.GOOS == "windows" {
			npmBin = "npm.cmd"
		}
		log.Println("[INFO] [GIT-SYNC] GitHub Pages (npm run deploy) を更新しています...")
		if _, err := runCmdOutput(cfg.FrontendDir, npmBin, "run", "deploy"); err != nil {
			log.Printf("[ERROR] [GIT-SYNC] GitHub Pages デプロイ失敗 (次回周期で再試行します): %v\n", err)
			return
		}
		deployPending = false
		log.Println("[INFO] [GIT-SYNC] GitHub Pages の更新が完了しました。")
	}
}

func runCmdOutput(dir string, name string, args ...string) (string, error) {
	cmd := exec.Command(name, args...)
	cmd.Dir = dir
	// バックグラウンド実行時に認証プロンプトでハングするのを防止
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
	var outBuf, errBuf bytes.Buffer
	cmd.Stdout = &outBuf
	cmd.Stderr = &errBuf
	if err := cmd.Run(); err != nil {
		errDetail := strings.TrimSpace(errBuf.String())
		if errDetail == "" {
			errDetail = strings.TrimSpace(outBuf.String())
		}
		return "", fmt.Errorf("%w (%s)", err, errDetail)
	}
	return strings.TrimSpace(outBuf.String()), nil
}

func runCmdCheck(dir string, name string, args ...string) error {
	cmd := exec.Command(name, args...)
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), "GIT_TERMINAL_PROMPT=0")
	return cmd.Run()
}
