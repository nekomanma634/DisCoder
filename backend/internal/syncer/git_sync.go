package syncer

import (
	"bytes"
	"context"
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

	"discoder/internal/config"
)

// GitSyncer はバックグラウンドで GitHub push および gh-pages デプロイを自動実行する。
type GitSyncer struct {
	cfg           config.GitSyncConfig
	mu            sync.Mutex
	deployPending bool
	ctx           context.Context
	cancel        context.CancelFunc
	wg            sync.WaitGroup
}

// NewGitSyncer は環境設定を自動補完して GitSyncer を生成する。
func NewGitSyncer(base config.GitSyncConfig) *GitSyncer {
	cfg := base
	if cfg.Enabled {
		if cfg.RepoDir == "" {
			if detected, err := runCmdOutput(".", "git", "rev-parse", "--show-toplevel"); err == nil && detected != "" {
				cfg.RepoDir = detected
			} else {
				cfg.RepoDir = ".."
			}
		}

		if cfg.Remote == "" {
			cfg.Remote = "origin"
		}

		if cfg.Branch == "" {
			if detected, err := runCmdOutput(cfg.RepoDir, "git", "rev-parse", "--abbrev-ref", "HEAD"); err == nil && detected != "" && detected != "HEAD" {
				cfg.Branch = detected
			} else {
				cfg.Branch = "main"
			}
		}

		frontendDir := filepath.Join(cfg.RepoDir, "frontend")
		if _, err := os.Stat(frontendDir); err != nil {
			if _, err2 := os.Stat(filepath.Join("..", "frontend")); err2 == nil {
				frontendDir = filepath.Join("..", "frontend")
			}
		}
		cfg.FrontendDir = frontendDir

		deployOpt := strings.TrimSpace(os.Getenv("AUTO_DEPLOY_GH_PAGES"))
		cfg.DeployGhPages = (deployOpt == "" || strings.EqualFold(deployOpt, "true") || deployOpt == "1") &&
			hasNpmDeployScript(cfg.FrontendDir)
	}

	ctx, cancel := context.WithCancel(context.Background())
	return &GitSyncer{
		cfg:    cfg,
		ctx:    ctx,
		cancel: cancel,
	}
}

// Start は有効化されている場合に自動同期ループを開始する。
func (g *GitSyncer) Start() {
	if !g.cfg.Enabled {
		log.Println("[INFO] [GIT-SYNC] 自動GitHub同期は無効です (AUTO_GIT_PUSH=true で有効化)")
		return
	}

	log.Printf("[INFO] [GIT-SYNC] 自動GitHub同期を開始しました (間隔: %v, リモート: %s/%s, gh-pages自動デプロイ: %v)\n",
		g.cfg.Interval, g.cfg.Remote, g.cfg.Branch, g.cfg.DeployGhPages)

	g.wg.Add(1)
	go g.loop()
}

// Stop は実行中の同期処理を待って安全に停止する。
func (g *GitSyncer) Stop() {
	g.cancel()
	g.wg.Wait()
}

func (g *GitSyncer) loop() {
	defer g.wg.Done()

	initTimer := time.NewTimer(5 * time.Second)
	select {
	case <-g.ctx.Done():
		initTimer.Stop()
		return
	case <-initTimer.C:
	}

	g.runOnce()

	ticker := time.NewTicker(g.cfg.Interval)
	defer ticker.Stop()

	for {
		select {
		case <-g.ctx.Done():
			return
		case <-ticker.C:
			g.runOnce()
		}
	}
}

func (g *GitSyncer) runOnce() {
	if !g.mu.TryLock() {
		return
	}
	defer g.mu.Unlock()

	statusOut, err := runCmdOutput(g.cfg.RepoDir, "git", "status", "--porcelain")
	if err != nil {
		log.Printf("[ERROR] [GIT-SYNC] git status 失敗: %v\n", err)
		return
	}

	committedNewChanges := false

	if statusOut != "" {
		if _, err := runCmdOutput(g.cfg.RepoDir, "git", "add", "-A"); err != nil {
			log.Printf("[ERROR] [GIT-SYNC] git add 失敗: %v\n", err)
			return
		}

		_, _ = runCmdOutput(g.cfg.RepoDir, "git", "reset", "--",
			".env", "backend/.env", "discoder-backend/.env",
			"discoder.db", "backend/discoder.db", "discoder-backend/discoder.db",
		)

		if err := runCmdCheck(g.cfg.RepoDir, "git", "diff", "--cached", "--quiet"); err != nil {
			commitMsg := fmt.Sprintf("chore(auto): update contest & ranking data (%s)", time.Now().Local().Format("2006-01-02 15:04:05"))
			if _, err := runCmdOutput(g.cfg.RepoDir, "git", "commit", "-m", commitMsg); err != nil {
				log.Printf("[ERROR] [GIT-SYNC] git commit 失敗: %v\n", err)
				return
			}
			committedNewChanges = true
		}
	}

	unpushedCount := 0
	if countStr, err := runCmdOutput(g.cfg.RepoDir, "git", "rev-list", "--count", fmt.Sprintf("%s/%s..HEAD", g.cfg.Remote, g.cfg.Branch)); err == nil {
		unpushedCount, _ = strconv.Atoi(countStr)
	} else if committedNewChanges {
		unpushedCount = 1
	}

	if unpushedCount > 0 {
		if _, err := runCmdOutput(g.cfg.RepoDir, "git", "push", g.cfg.Remote, g.cfg.Branch); err != nil {
			log.Printf("[ERROR] [GIT-SYNC] git push 失敗 (%s/%s): %v\n", g.cfg.Remote, g.cfg.Branch, err)
			return
		}
		log.Printf("[INFO] [GIT-SYNC] GitHub へ自動 push しました (%s/%s, %d コミット)\n", g.cfg.Remote, g.cfg.Branch, unpushedCount)
		if g.cfg.DeployGhPages {
			g.deployPending = true
		}
	}

	if g.cfg.DeployGhPages && g.deployPending {
		npmBin := "npm"
		if runtime.GOOS == "windows" {
			npmBin = "npm.cmd"
		}
		log.Println("[INFO] [GIT-SYNC] GitHub Pages (npm run deploy) を更新しています...")
		if _, err := runCmdOutput(g.cfg.FrontendDir, npmBin, "run", "deploy"); err != nil {
			log.Printf("[ERROR] [GIT-SYNC] GitHub Pages デプロイ失敗 (次回周期で再試行します): %v\n", err)
			return
		}
		g.deployPending = false
		log.Println("[INFO] [GIT-SYNC] GitHub Pages の更新が完了しました。")
	}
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

func runCmdOutput(dir string, name string, args ...string) (string, error) {
	cmd := exec.Command(name, args...)
	cmd.Dir = dir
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
