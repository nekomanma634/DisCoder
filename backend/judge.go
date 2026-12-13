package main

import (
	"bufio"
	"bytes"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"
)

type Submission struct {
	UserID      string
	Username    string
	ProblemID   string
	Filename    string
	FilePath    string
	DMChannelID string
	SubmittedAt time.Time
	IsTest      bool
	IsUpsolve   bool
	ContestID   string
}

type RunnerMetrics struct {
	Status   string `json:"status"`
	WallUs   int64  `json:"wall_us"`
	CpuUs    int64  `json:"cpu_us"`
	MemKB    int64  `json:"mem_kb"`
	ExitCode int    `json:"exit_code"`
	Signal   int    `json:"signal"`
}

const runnerVersion = "v1"

// コンテナ内で解答プロセスを直接計測・制限する軽量Cランナー
const runnerSourceC = `
#define _GNU_SOURCE
#include <errno.h>
#include <fcntl.h>
#include <signal.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <sys/resource.h>
#include <sys/time.h>
#include <sys/types.h>
#include <sys/wait.h>
#include <time.h>
#include <unistd.h>

static void sigchld_handler(int sig) {
    (void)sig;
}

static long long diff_us(struct timespec start, struct timespec end) {
    return (long long)(end.tv_sec - start.tv_sec) * 1000000LL +
           (long long)(end.tv_nsec - start.tv_nsec) / 1000LL;
}

int main(int argc, char **argv) {
    // 使い方: discoder-runner <time_limit_ms> <mem_limit_kb> <in_path> -- <cmd...>
    if (argc < 6 || strcmp(argv[4], "--") != 0) {
        fprintf(stderr, "{\"status\":\"IE\",\"wall_us\":0,\"cpu_us\":0,\"mem_kb\":0,\"exit_code\":-1,\"signal\":0}\n");
        return 0;
    }

    long long time_limit_ms = atoll(argv[1]);
    long long mem_limit_kb = atoll(argv[2]);
    const char *in_path = argv[3];
    char **cmd_argv = &argv[5];

    if (time_limit_ms <= 0) time_limit_ms = 2000;
    if (mem_limit_kb <= 0) mem_limit_kb = 1024 * 1024;
    long long time_limit_us = time_limit_ms * 1000LL;

    int in_fd = open(in_path, O_RDONLY);
    if (in_fd < 0) {
        fprintf(stderr, "{\"status\":\"IE\",\"wall_us\":0,\"cpu_us\":0,\"mem_kb\":0,\"exit_code\":-1,\"signal\":0}\n");
        return 0;
    }

    int devnull_fd = open("/dev/null", O_WRONLY);
    if (devnull_fd < 0) {
        close(in_fd);
        fprintf(stderr, "{\"status\":\"IE\",\"wall_us\":0,\"cpu_us\":0,\"mem_kb\":0,\"exit_code\":-1,\"signal\":0}\n");
        return 0;
    }

    // SIGCHLD を確実に sigtimedwait で受けるための設定
    struct sigaction sa;
    memset(&sa, 0, sizeof(sa));
    sa.sa_handler = sigchld_handler;
    sigemptyset(&sa.sa_mask);
    sigaction(SIGCHLD, &sa, NULL);

    sigset_t mask, oldmask;
    sigemptyset(&mask);
    sigaddset(&mask, SIGCHLD);
    sigprocmask(SIG_BLOCK, &mask, &oldmask);

    struct timespec t_start, t_end;
    clock_gettime(CLOCK_MONOTONIC, &t_start);

    pid_t pid = fork();
    if (pid < 0) {
        close(in_fd);
        close(devnull_fd);
        fprintf(stderr, "{\"status\":\"IE\",\"wall_us\":0,\"cpu_us\":0,\"mem_kb\":0,\"exit_code\":-1,\"signal\":0}\n");
        return 0;
    }

    if (pid == 0) {
        // --- 子プロセス（解答プログラム） ---
        setpgid(0, 0);
        sigprocmask(SIG_SETMASK, &oldmask, NULL);

        dup2(in_fd, STDIN_FILENO);
        dup2(devnull_fd, STDERR_FILENO);
        close(in_fd);
        close(devnull_fd);

        // 仮想メモリ制限は Go/Java/Mono の予約領域を考慮し安全弁として余裕を持たせ、
        // 実メモリ超過は終了時の ru_maxrss で厳密に MLE 判定する
        long long as_kb = mem_limit_kb * 2;
        if (as_kb < 2097152LL) as_kb = 2097152LL; // 最低 2GB の仮想アドレス安全弁
        struct rlimit rl_as;
        rl_as.rlim_cur = (rlim_t)as_kb * 1024ULL;
        rl_as.rlim_max = (rlim_t)as_kb * 1024ULL;
        setrlimit(RLIMIT_AS, &rl_as);

        // CPU時間のハード安全弁（制限秒数 + 1秒）
        rlim_t cpu_sec = (rlim_t)((time_limit_ms + 999) / 1000 + 1);
        struct rlimit rl_cpu = { cpu_sec, cpu_sec + 1 };
        setrlimit(RLIMIT_CPU, &rl_cpu);

        execvp(cmd_argv[0], cmd_argv);
        _exit(127);
    }

    // --- 親プロセス（計測・監視） ---
    setpgid(pid, pid);
    close(in_fd);
    close(devnull_fd);

    int wstatus = 0;
    struct rusage ru;
    memset(&ru, 0, sizeof(ru));
    int timed_out = 0;

    while (1) {
        pid_t r = wait4(pid, &wstatus, WNOHANG, &ru);
        if (r == pid) {
            clock_gettime(CLOCK_MONOTONIC, &t_end);
            break;
        }
        if (r < 0 && errno != EINTR) {
            clock_gettime(CLOCK_MONOTONIC, &t_end);
            break;
        }

        struct timespec now;
        clock_gettime(CLOCK_MONOTONIC, &now);
        long long elapsed_us = diff_us(t_start, now);
        if (elapsed_us >= time_limit_us) {
            timed_out = 1;
            kill(-pid, SIGKILL);
            wait4(pid, &wstatus, 0, &ru);
            clock_gettime(CLOCK_MONOTONIC, &t_end);
            break;
        }

        long long rem_us = time_limit_us - elapsed_us;
        struct timespec wait_ts;
        wait_ts.tv_sec = rem_us / 1000000LL;
        wait_ts.tv_nsec = (rem_us % 1000000LL) * 1000LL;
        sigtimedwait(&mask, NULL, &wait_ts);
    }

    long long wall_us = diff_us(t_start, t_end);
    if (wall_us < 0) wall_us = 0;
    long long cpu_us = (long long)ru.ru_utime.tv_sec * 1000000LL + (long long)ru.ru_utime.tv_usec +
                       (long long)ru.ru_stime.tv_sec * 1000000LL + (long long)ru.ru_stime.tv_usec;
    long mem_kb = ru.ru_maxrss;

    int exit_code = -1;
    int sig = 0;
    if (WIFEXITED(wstatus)) {
        exit_code = WEXITSTATUS(wstatus);
    } else if (WIFSIGNALED(wstatus)) {
        sig = WTERMSIG(wstatus);
    }

    const char *status_str = "OK";
    if (timed_out || wall_us > time_limit_us || cpu_us > time_limit_us || sig == SIGXCPU) {
        status_str = "TLE";
    } else if (mem_kb > mem_limit_kb) {
        status_str = "MLE";
    } else if (sig != 0 || exit_code != 0) {
        status_str = "RE";
    }

    fprintf(stderr,
        "{\"status\":\"%s\",\"wall_us\":%lld,\"cpu_us\":%lld,\"mem_kb\":%ld,\"exit_code\":%d,\"signal\":%d}\n",
        status_str, wall_us, cpu_us, mem_kb, exit_code, sig);
    return 0;
}
`

var JudgeQueue chan Submission

func initJudgeQueues(dg *discordgo.Session) {
	ensureSandbox()

	JudgeQueue = make(chan Submission, 1000)

	workerCount := 2
	if countStr := os.Getenv("WORKER_COUNT"); countStr != "" {
		if count, err := strconv.Atoi(countStr); err == nil && count > 0 {
			workerCount = count
		} else {
			log.Printf("[WARN] WORKER_COUNT の値 '%s' が不正です。デフォルトの %d を使用します。\n", countStr, workerCount)
		}
	}

	for i := 1; i <= workerCount; i++ {
		go judgeWorker(dg, i)
	}
	log.Printf("[INFO] ジャッジシステムをワーカー数 %d で起動しました。\n", workerCount)
}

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
		} else if response == "n" || response == "no" {
			return false
		}
	}
}

func ensureSandbox() {
	containerName := "discoder-sandbox"
	log.Println("[DOCKER] サンドボックスコンテナの状態を確認しています...")

	cmd := exec.Command("docker", "ps", "-a", "--format", "{{.Names}}", "-f", "name="+containerName)
	out, _ := cmd.Output()

	if !strings.Contains(string(out), containerName) {
		if !askForConfirmation("[DOCKER] サンドボックスコンテナが見つかりません。新規作成してよろしいですか？") {
			log.Fatal("[FATAL] セットアップを中止しました。ジャッジシステムを起動できません。")
		}

		log.Println("[DOCKER] サンドボックスコンテナを新規作成しています...")
		cwd, _ := os.Getwd()
		volumePath := filepath.ToSlash(cwd) + ":/host"

		runCmd := exec.Command("docker", "run", "-d", "--name", containerName, "-v", volumePath, "ubuntu:latest", "sleep", "infinity")
		if err := runCmd.Run(); err != nil {
			log.Fatalf("[FATAL] コンテナの作成に失敗しました: %v", err)
		}
	} else {
		exec.Command("docker", "start", containerName).Run()
	}

	pkgs, cmds := getRequiredPackages()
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
		exec.Command("docker", "exec", "-e", "DEBIAN_FRONTEND=noninteractive", containerName, "apt-get", "update").Run()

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

	ensureSandboxRunner(containerName)
}

// コンテナ内に計測ランナー (/usr/local/bin/discoder-runner) を配置・ビルドする
func ensureSandboxRunner(containerName string) {
	checkCmd := exec.Command(
		"docker", "exec", containerName, "sh", "-c",
		fmt.Sprintf("[ -x /usr/local/bin/discoder-runner ] && [ \"$(cat /usr/local/bin/discoder-runner.version 2>/dev/null)\" = \"%s\" ]", runnerVersion),
	)
	if checkCmd.Run() == nil {
		return
	}

	log.Printf("[DOCKER] ジャッジ用計測ランナー (%s) をビルドしています...\n", runnerVersion)
	buildCmd := exec.Command(
		"docker", "exec", "-i", containerName, "sh", "-c",
		fmt.Sprintf("gcc -O2 -x c - -o /usr/local/bin/discoder-runner && printf '%s' > /usr/local/bin/discoder-runner.version", runnerVersion),
	)
	buildCmd.Stdin = strings.NewReader(runnerSourceC)
	out, err := buildCmd.CombinedOutput()
	if err != nil {
		log.Fatalf("[FATAL] 計測ランナーのビルドに失敗しました: %v\n%s", err, string(out))
	}
	log.Println("[DOCKER] 計測ランナーのビルドが完了しました。")
}

func judgeWorker(s *discordgo.Session, workerID int) {
	for sub := range JudgeQueue {
		log.Printf("[JUDGE] [Worker %d] %s さんの提出 (問題: %s) を処理開始...\n", workerID, sub.Username, sub.ProblemID)

		result, details := runJudgeLogic(sub)
		duration := time.Since(sub.SubmittedAt).Round(time.Millisecond)
		log.Printf("[JUDGE] [FINISHED] User: %s, Problem: %s, Result: %s, TotalElapsed: %v\n", sub.Username, sub.ProblemID, result, duration)

		prefix := ""
		if sub.IsTest {
			prefix = "🔧 **[ADMIN TEST RESULT]**\n"
		}

		resultMsg := fmt.Sprintf("%s✅ ジャッジ完了\n問題: `%s`\n結果: **%s**\nジャッジ所要時間: %v", prefix, sub.ProblemID, result, duration)

		if strings.HasPrefix(result, "AC") && sub.ContestID != "" && !sub.IsTest {
			isFirst, addedScore, err := AddScoreIfFirstAC(sub.UserID, sub.ProblemID, sub.ContestID, sub.IsUpsolve, sub.SubmittedAt)
			if err != nil {
				log.Printf("[ERROR] [DB] スコア加算失敗: %v\n", err)
			} else if isFirst {
				if sub.IsUpsolve {
					resultMsg += fmt.Sprintf("\n\n📚 **終了後 初AC (Upsolve)！** 終了後ランキングに **+%d点** 記録されました。\n（※本番順位およびユーザーレーティングには影響しません）", addedScore)
				} else {
					resultMsg += fmt.Sprintf("\n\n🎉 **初AC！** コンテストスコアに **+%d点** 加算されました！", addedScore)
				}
			} else {
				resultMsg += "\n\nℹ️ (この問題はすでにAC済みのため、スコア加算はありません)"
			}
		}

		if details != "" {
			resultMsg += "\n\n" + details
		}

		s.ChannelMessageSend(sub.DMChannelID, resultMsg)
	}
}

func needsShell(cmd string) bool {
	return strings.ContainsAny(cmd, "|&;<>()$`\"'*?~")
}

func formatExecTime(us int64) string {
	if us < 1000 {
		return fmt.Sprintf("%.2f ms", float64(us)/1000.0)
	}
	return fmt.Sprintf("%d ms", (us+500)/1000)
}

func runJudgeLogic(sub Submission) (string, string) {
	ext := filepath.Ext(sub.Filename)

	problemDir := filepath.Join("problems", sub.ProblemID)
	if sub.ContestID != "" {
		problemDir = filepath.Join("contests", sub.ContestID, "problems", sub.ProblemID)
	}

	inDir := filepath.Join(problemDir, "in")
	outDir := filepath.Join(problemDir, "out")

	inFiles, err := os.ReadDir(inDir)
	if err != nil {
		log.Printf("[ERROR] [JUDGE] テストケース(in)が見つかりません。パス: %s, 詳細: %v\n", inDir, err)
		return "IE (Internal Error)", ""
	}

	sandboxContainer := "discoder-sandbox"
	langConfig, ok := SupportedLanguages[ext]
	if !ok {
		log.Printf("[WARN] [JUDGE] 未対応の言語での提出: %s (ユーザー: %s)\n", ext, sub.Username)
		return "CE (未対応の言語)", ""
	}

	compileCmd := strings.ReplaceAll(langConfig.CompileCmd, "{filepath}", filepath.ToSlash(sub.FilePath))
	runCmd := strings.ReplaceAll(langConfig.RunCmd, "{filepath}", filepath.ToSlash(sub.FilePath))

	if compileCmd != "" {
		cmd := exec.Command("docker", "exec", sandboxContainer, "sh", "-c", compileCmd)
		out, err := cmd.CombinedOutput()
		if err != nil {
			errMsg := strings.TrimSpace(string(out))
			if len(errMsg) > 1000 {
				errMsg = string([]rune(errMsg)[:1000]) + "\n... (以降省略)"
			}
			log.Printf("[ERROR] [JUDGE] CE: %s さんの提出 (問題: %s)\n--- コンパイルエラー詳細 ---\n%s\n--------------------------\n", sub.Username, sub.ProblemID, errMsg)
			return "CE (コンパイルエラー)", fmt.Sprintf("```text\n%s\n```", errMsg)
		}
	}

	type ProblemConfig struct {
		TimeLimit   float64 `json:"time_limit"`
		MemoryLimit int     `json:"memory_limit"`
	}

	configPath := filepath.Join(problemDir, "config.json")
	configData, err := os.ReadFile(configPath)
	var pConfig ProblemConfig
	if err == nil {
		json.Unmarshal(configData, &pConfig)
	}
	if pConfig.TimeLimit <= 0 {
		pConfig.TimeLimit = 2.0
	}
	if pConfig.MemoryLimit <= 0 {
		pConfig.MemoryLimit = 1024
	}

	timeLimitMs := int64(math.Round(pConfig.TimeLimit * 1000))
	memoryLimitKB := int64(pConfig.MemoryLimit) * 1024
	// Docker の通信遅延で TLE が IE に誤爆しないよう十分な保険タイムアウトを確保
	goTimeout := time.Duration(timeLimitMs)*time.Millisecond + 5*time.Second

	var runArgs []string
	if needsShell(runCmd) {
		runArgs = []string{"sh", "-c", "exec " + runCmd}
	} else {
		runArgs = strings.Fields(runCmd)
	}

	var detailLines []string
	var maxTimeUs int64 = 0
	var maxMemoryKB int64 = 0
	allAC := true

	for _, file := range inFiles {
		if !strings.HasSuffix(file.Name(), ".in") {
			continue
		}

		baseName := strings.TrimSuffix(file.Name(), ".in")
		inPath := filepath.Join(inDir, file.Name())
		outPath := filepath.Join(outDir, baseName+".out")

		expectedOutputBytes, err := os.ReadFile(outPath)
		if err != nil {
			log.Printf("[ERROR] [JUDGE] 出力ファイル(.out)の読み込みに失敗: %s\n", outPath)
			return "IE (Internal Error)", ""
		}
		expectedOutput := strings.TrimSpace(string(expectedOutputBytes))

		// コンテナ内から /host 経由で入力ファイルを直接開く
		containerInPath := "/host/" + strings.TrimPrefix(filepath.ToSlash(inPath), "/")
		dockerArgs := []string{
			"exec", sandboxContainer,
			"/usr/local/bin/discoder-runner",
			strconv.FormatInt(timeLimitMs, 10),
			strconv.FormatInt(memoryLimitKB, 10),
			containerInPath,
			"--",
		}
		dockerArgs = append(dockerArgs, runArgs...)

		cmd := exec.Command("docker", dockerArgs...)
		var outBuf, errBuf bytes.Buffer
		cmd.Stdout = &outBuf
		cmd.Stderr = &errBuf

		if err := cmd.Start(); err != nil {
			log.Printf("[ERROR] [JUDGE] docker exec 起動失敗: %v\n", err)
			return "IE (ジャッジ起動エラー)", ""
		}

		done := make(chan error, 1)
		go func() { done <- cmd.Wait() }()

		var isGoTimeout bool
		var execErr error
		select {
		case <-time.After(goTimeout):
			cmd.Process.Kill()
			<-done
			isGoTimeout = true
		case execErr = <-done:
		}

		if isGoTimeout {
			log.Printf("[JUDGE] [CASE] %s (問題: %s, %s) -> IE (Go監視タイムアウト)", sub.Username, sub.ProblemID, baseName)
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (監視タイムアウト)", baseName))
			return "IE (ジャッジシステム遅延エラー)", formatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines)
		}

		var metrics RunnerMetrics
		if err := json.Unmarshal(bytes.TrimSpace(errBuf.Bytes()), &metrics); err != nil {
			log.Printf("[ERROR] [JUDGE] ランナー出力解析失敗: err=%v, execErr=%v, stderr=%q\n", err, execErr, errBuf.String())
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (計測失敗)", baseName))
			return "IE (計測エラー)", formatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines)
		}

		// Wall Time と CPU Time の大きい方を実行時間として採用
		caseTimeUs := metrics.WallUs
		if metrics.CpuUs > caseTimeUs {
			caseTimeUs = metrics.CpuUs
		}
		if caseTimeUs > maxTimeUs {
			maxTimeUs = caseTimeUs
		}
		if metrics.MemKB > maxMemoryKB {
			maxMemoryKB = metrics.MemKB
		}

		timeLabel := formatExecTime(caseTimeUs)
		memMb := float64(metrics.MemKB) / 1024.0

		switch metrics.Status {
		case "IE":
			log.Printf("[JUDGE] [CASE] %s (問題: %s, %s) -> IE", sub.Username, sub.ProblemID, baseName)
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE", baseName))
			return "IE (ジャッジ内部エラー)", formatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines)
		case "TLE":
			log.Printf("[JUDGE] [CASE] %s (問題: %s, %s) -> TLE (wall=%.2fms, cpu=%.2fms, %.1f MB)", sub.Username, sub.ProblemID, baseName, float64(metrics.WallUs)/1000.0, float64(metrics.CpuUs)/1000.0, memMb)
			detailLines = append(detailLines, fmt.Sprintf("`%s`: ⏳ TLE (%s, %.1f MB)", baseName, timeLabel, memMb))
			return "TLE (実行時間制限超過)", formatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines)
		case "MLE":
			log.Printf("[JUDGE] [CASE] %s (問題: %s, %s) -> MLE (wall=%.2fms, %.1f MB)", sub.Username, sub.ProblemID, baseName, float64(metrics.WallUs)/1000.0, memMb)
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💥 MLE (%s, %.1f MB)", baseName, timeLabel, memMb))
			return "MLE (メモリ制限超過)", formatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines)
		case "RE":
			log.Printf("[JUDGE] [CASE] %s (問題: %s, %s) -> RE (exit=%d, sig=%d, wall=%.2fms, %.1f MB)", sub.Username, sub.ProblemID, baseName, metrics.ExitCode, metrics.Signal, float64(metrics.WallUs)/1000.0, memMb)
			detailLines = append(detailLines, fmt.Sprintf("`%s`: ⚠️ RE (%s, %.1f MB)", baseName, timeLabel, memMb))
			return "RE (実行時エラー)", formatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines)
		}

		actualOutput := strings.TrimSpace(outBuf.String())
		if actualOutput != expectedOutput {
			log.Printf("[JUDGE] [CASE] %s (問題: %s, %s) -> WA (wall=%.2fms, cpu=%.2fms, %.1f MB)", sub.Username, sub.ProblemID, baseName, float64(metrics.WallUs)/1000.0, float64(metrics.CpuUs)/1000.0, memMb)
			detailLines = append(detailLines, fmt.Sprintf("`%s`: ❌ WA (%s, %.1f MB)", baseName, timeLabel, memMb))
			allAC = false
			break
		}

		log.Printf("[JUDGE] [CASE] %s (問題: %s, %s) -> AC (wall=%.2fms, cpu=%.2fms, %.1f MB)", sub.Username, sub.ProblemID, baseName, float64(metrics.WallUs)/1000.0, float64(metrics.CpuUs)/1000.0, memMb)
		detailLines = append(detailLines, fmt.Sprintf("`%s`: ✅ AC (%s, %.1f MB)", baseName, timeLabel, memMb))
	}

	if allAC {
		return "AC (正解)", formatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines)
	}
	return "WA (不正解)", formatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines)
}

func formatDetails(maxTimeUs int64, maxMemKB int64, limitTime float64, limitMem int, lines []string) string {
	maxMemMB := float64(maxMemKB) / 1024.0
	limitTimeMs := int64(math.Round(limitTime * 1000))

	detailStr := fmt.Sprintf("⏱️ **実行時間**: `%s` / 制限 `%d ms`\n💾 **メモリ**: `%.1f MB` / 制限 `%d MB`\n**[テストケース詳細]**\n%s",
		formatExecTime(maxTimeUs), limitTimeMs, maxMemMB, limitMem, strings.Join(lines, "\n"))

	if len(detailStr) > 1500 {
		return detailStr[:1500] + "\n... (Discordの文字数制限のため以降省略)"
	}
	return detailStr
}

func getRequiredPackages() (pkgs []string, cmds []string) {
	pkgSet := make(map[string]bool)
	for _, config := range SupportedLanguages {
		if config.Package != "" && !pkgSet[config.Package] {
			pkgSet[config.Package] = true
			pkgs = append(pkgs, config.Package)
			cmds = append(cmds, config.CheckCmd)
		}
	}
	// 計測ランナーのビルドに gcc を確実に含める
	if !pkgSet["gcc"] {
		pkgSet["gcc"] = true
		pkgs = append(pkgs, "gcc")
		cmds = append(cmds, "gcc")
	}
	return pkgs, cmds
}
