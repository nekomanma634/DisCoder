package judge

import (
	"bufio"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"strings"

	"discoder/internal/config"
)

func askForConfirmation(prompt string) bool {
	reader := bufio.NewReader(os.Stdin)
	for {
		fmt.Printf("%s [Y/n]: ", prompt)
		response, err := reader.ReadString('\n')
		if err != nil {
			log.Fatal(err)
		}
		response = strings.ToLower(strings.TrimSpace(response))

		if response == "y" || response == "yes" || response == "" {
			return true
		}
		if response == "n" || response == "no" {
			return false
		}
	}
}

// EnsureSandbox は起動時にサンドボックスコンテナ・言語パッケージ・計測ランナーを準備する。
func (e *Engine) EnsureSandbox() {
	containerName := e.cfg.SandboxContainerName
	log.Println("[DOCKER] サンドボックスコンテナの状態を確認しています...")

	if !e.SandboxExists() {
		if !askForConfirmation("[DOCKER] サンドボックスコンテナが見つかりません。新規作成してよろしいですか？") {
			log.Fatal("[FATAL] セットアップを中止しました。ジャッジシステムを起動できません。")
		}

		log.Println("[DOCKER] サンドボックスコンテナを新規作成しています...")
		if err := e.createSandboxContainer(); err != nil {
			log.Fatalf("[FATAL] コンテナの作成に失敗しました: %v", err)
		}
	} else {
		_ = exec.Command("docker", "start", containerName).Run()
	}

	pkgs, cmds := config.GetRequiredPackages(e.cfg.Languages)
	if len(pkgs) == 0 {
		log.Println("[WARN] languages.json に有効なパッケージ情報がありません。")
		return
	}

	needsInstall := false
	for _, cmdName := range cmds {
		if err := exec.Command("docker", "exec", containerName, "which", cmdName).Run(); err != nil {
			needsInstall = true
			break
		}
	}

	if needsInstall {
		prompt := fmt.Sprintf("[DOCKER] 必要なパッケージが不足しています。自動インストール(%s)を開始してよろしいですか？ (1〜3分)", strings.Join(pkgs, ", "))
		if !askForConfirmation(prompt) {
			log.Fatal("[FATAL] セットアップを中止しました。")
		}

		log.Printf("[DOCKER] 自動インストールを開始します: %v\n", pkgs)
		_ = exec.Command("docker", "exec", "-e", "DEBIAN_FRONTEND=noninteractive", containerName, "apt-get", "update").Run()

		installArgs := append([]string{"exec", "-e", "DEBIAN_FRONTEND=noninteractive", containerName, "apt-get", "install", "-y", "--no-install-recommends"}, pkgs...)
		installCmd := exec.Command("docker", installArgs...)
		installCmd.Stdout = os.Stdout
		installCmd.Stderr = os.Stderr
		if err := installCmd.Run(); err != nil {
			log.Fatalf("[FATAL] コンパイラのインストールに失敗しました: %v", err)
		}
		log.Println("[DOCKER] 環境のセットアップが完了しました。")
	} else {
		log.Println("[DOCKER] サンドボックス環境は正常にセットアップされています。")
	}

	if err := e.EnsureSandboxRunner(); err != nil {
		log.Fatalf("[FATAL] 計測ランナーのビルドに失敗しました: %v", err)
	}
}

// EnsureSandboxRunner はコンテナ内に discoder-runner バイナリが無ければビルドする。
func (e *Engine) EnsureSandboxRunner() error {
	containerName := e.cfg.SandboxContainerName
	checkCmd := exec.Command(
		"docker", "exec", containerName, "sh", "-c",
		fmt.Sprintf("[ -x /usr/local/bin/discoder-runner ] && [ \"$(cat /usr/local/bin/discoder-runner.version 2>/dev/null)\" = \"%s\" ]", runnerVersion),
	)
	if checkCmd.Run() == nil {
		return nil
	}

	log.Printf("[DOCKER] ジャッジ用計測ランナー (%s) をビルドしています...\n", runnerVersion)
	buildCmd := exec.Command(
		"docker", "exec", "-i", containerName, "sh", "-c",
		fmt.Sprintf("gcc -O2 -x c - -o /usr/local/bin/discoder-runner && printf '%s' > /usr/local/bin/discoder-runner.version", runnerVersion),
	)
	buildCmd.Stdin = strings.NewReader(runnerSourceC)
	out, err := buildCmd.CombinedOutput()
	if err != nil {
		return fmt.Errorf("%w\n%s", err, string(out))
	}
	log.Println("[DOCKER] 計測ランナーのビルドが完了しました。")
	return nil
}

// SandboxExists はサンドボックスコンテナが存在するか確認する。
func (e *Engine) SandboxExists() bool {
	containerName := e.cfg.SandboxContainerName
	out, _ := exec.Command("docker", "ps", "-a", "--format", "{{.Names}}", "-f", "name="+containerName).Output()
	return strings.Contains(string(out), containerName)
}

// SandboxStatus はコンテナ状態・リソース使用量・各言語のバージョン一覧を返す。
func (e *Engine) SandboxStatus() (string, bool) {
	containerName := e.cfg.SandboxContainerName
	cmd := exec.Command(
		"docker", "ps", "-a",
		"--filter", "name="+containerName,
		"--format", "コンテナID: {{.ID}}\nイメージ: {{.Image}}\n状態: {{.Status}}\n起動時間: {{.RunningFor}}",
	)
	out, _ := cmd.CombinedOutput()
	if len(out) == 0 {
		return "", false
	}

	statusText := strings.TrimSpace(string(out))
	if strings.Contains(statusText, "状態: Up") {
		statsCmd := exec.Command("docker", "stats", "--no-stream", "--format", "CPU使用率: {{.CPUPerc}}\nメモリ使用量: {{.MemUsage}}", containerName)
		if statsOut, _ := statsCmd.CombinedOutput(); len(statsOut) > 0 {
			statusText += "\n" + strings.TrimSpace(string(statsOut))
		}

		statusText += "\n\n[インストール済み環境]"
		for ext, langCfg := range e.cfg.Languages {
			if langCfg.VersionCmd == "" {
				continue
			}
			vcCmd := exec.Command("docker", "exec", containerName, "sh", "-c", langCfg.VersionCmd)
			if vcOut, err := vcCmd.CombinedOutput(); err == nil && len(vcOut) > 0 {
				statusText += fmt.Sprintf("\n・[%s] %s", ext, strings.TrimSpace(string(vcOut)))
			}
		}
	}

	return statusText, true
}

// StartExistingSandbox は既存のサンドボックスコンテナを起動する。
func (e *Engine) StartExistingSandbox() {
	_ = exec.Command("docker", "start", e.cfg.SandboxContainerName).Run()
	_ = e.EnsureSandboxRunner()
	log.Println("[INFO] [DOCKER] 既存のサンドボックスコンテナを手動で起動しました。")
}

// StopSandbox はサンドボックスコンテナを一時停止する。
func (e *Engine) StopSandbox() {
	_ = exec.Command("docker", "stop", e.cfg.SandboxContainerName).Run()
	log.Println("[INFO] [DOCKER] サンドボックスコンテナを手動で一時停止しました。")
}

// DeleteSandbox はサンドボックスコンテナを強制削除する。
func (e *Engine) DeleteSandbox() {
	_ = exec.Command("docker", "rm", "-f", e.cfg.SandboxContainerName).Run()
	log.Println("[INFO] [DOCKER] サンドボックスコンテナを手動で削除しました。")
}

// BuildNewSandbox はコンテナの新規作成とパッケージ・ランナー導入を実行し、進捗を onProgress へ通知する。
func (e *Engine) BuildNewSandbox(onProgress func(msg string)) {
	containerName := e.cfg.SandboxContainerName
	pkgs, _ := config.GetRequiredPackages(e.cfg.Languages)
	pkgListStr := strings.Join(pkgs, ", ")

	log.Println("[INFO] [DOCKER] サンドボックスの新規構築を開始します。")
	_ = e.createSandboxContainer()

	onProgress(fmt.Sprintf("⏳ コンテナを作成しました。パッケージリストを更新中...\nインストール予定: `%s`", pkgListStr))
	_ = exec.Command("docker", "exec", "-e", "DEBIAN_FRONTEND=noninteractive", containerName, "apt-get", "update").Run()

	onProgress(fmt.Sprintf("⏳ コンパイラをインストールしています...\n対象: `%s`\n※1〜2分かかります。このままお待ちください。", pkgListStr))
	installArgs := append([]string{"exec", "-e", "DEBIAN_FRONTEND=noninteractive", containerName, "apt-get", "install", "-y", "--no-install-recommends"}, pkgs...)
	_ = exec.Command("docker", installArgs...).Run()

	if err := e.EnsureSandboxRunner(); err != nil {
		log.Printf("[ERROR] [DOCKER] 計測ランナーのビルドに失敗: %v\n", err)
	}

	log.Println("[INFO] [DOCKER] サンドボックスの新規構築とセットアップが完了しました。")
	onProgress("🎉 サンドボックスの新規構築とセットアップが完了しました！ジャッジ可能な状態です。")
}

func (e *Engine) createSandboxContainer() error {
	cwd, _ := os.Getwd()
	volumePath := filepath.ToSlash(cwd) + ":/host"
	return exec.Command(
		"docker", "run", "-d",
		"--name", e.cfg.SandboxContainerName,
		"-v", volumePath,
		"ubuntu:latest", "sleep", "infinity",
	).Run()
}
