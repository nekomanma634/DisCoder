package judge

import (
	"bytes"
	"encoding/json"
	"fmt"
	"math"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"discoder/internal/model"
)

var tmpPathRegex = regexp.MustCompile(`/tmp\b`)

// IsolateTmpPath はコマンド中の /tmp を提出固有の作業ディレクトリへ置換する。
func IsolateTmpPath(cmd, workDir string) string {
	return tmpPathRegex.ReplaceAllString(cmd, workDir)
}

func needsShell(cmd string) bool {
	return strings.ContainsAny(cmd, "|&;<>()$`\"'*?~")
}

func buildRunArgs(runCmd string) []string {
	if needsShell(runCmd) {
		return []string{"sh", "-c", "exec " + runCmd}
	}
	return strings.Fields(runCmd)
}

// FormatExecTime はマイクロ秒単位の実行時間を表示用文字列へ変換する。
func FormatExecTime(us int64) string {
	if us < 1000 {
		return fmt.Sprintf("%.2f ms", float64(us)/1000.0)
	}
	return fmt.Sprintf("%d ms", (us+500)/1000)
}

// FormatDetails はテストケース詳細文字列を組み立てる（Discord 文字数制限のため 1500 文字で切り詰め）。
func FormatDetails(maxTimeUs int64, maxMemKB int64, limitTime float64, limitMem int, lines []string) string {
	maxMemMB := float64(maxMemKB) / 1024.0
	limitTimeMs := int64(math.Round(limitTime * 1000))

	detailStr := fmt.Sprintf("⏱️ **実行時間**: `%s` / 制限 `%d ms`\n💾 **メモリ**: `%.1f MB` / 制限 `%d MB`\n**[テストケース詳細]**\n%s",
		FormatExecTime(maxTimeUs), limitTimeMs, maxMemMB, limitMem, strings.Join(lines, "\n"))

	if len(detailStr) > 1500 {
		return detailStr[:1500] + "\n... (Discordの文字数制限のため以降省略)"
	}
	return detailStr
}

func truncateCompileError(raw string, maxRunes int) string {
	errMsg := strings.TrimSpace(raw)
	runes := []rune(errMsg)
	if len(runes) > maxRunes {
		return string(runes[:maxRunes]) + "\n... (以降省略)"
	}
	return errMsg
}

func (e *Engine) compileInSandbox(langCfg model.LangConfig, hostFilePath, workDir string) (runCmd string, compileErrOutput string, ok bool) {
	slashPath := filepath.ToSlash(hostFilePath)
	compileCmd := IsolateTmpPath(strings.ReplaceAll(langCfg.CompileCmd, "{filepath}", slashPath), workDir)
	runCmd = IsolateTmpPath(strings.ReplaceAll(langCfg.RunCmd, "{filepath}", slashPath), workDir)

	if compileCmd == "" {
		return runCmd, "", true
	}

	cmd := exec.Command("docker", "exec", e.cfg.SandboxContainerName, "sh", "-c", compileCmd)
	out, err := cmd.CombinedOutput()
	if err != nil {
		return runCmd, truncateCompileError(string(out), 1000), false
	}
	return runCmd, "", true
}

type caseExecResult struct {
	Stdout     []byte
	Metrics    model.RunnerMetrics
	TimedOutGo bool
	StartErr   error
	MetricsErr error
	ExecErr    error
	RawStderr  string
}

func (e *Engine) execCaseInSandbox(
	containerInPath string,
	timeLimitMs int64,
	memoryLimitKB int64,
	goTimeout time.Duration,
	runArgs []string,
) caseExecResult {
	dockerArgs := []string{
		"exec", e.cfg.SandboxContainerName,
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
		return caseExecResult{StartErr: err}
	}

	done := make(chan error, 1)
	go func() { done <- cmd.Wait() }()

	var execErr error
	select {
	case <-time.After(goTimeout):
		_ = cmd.Process.Kill()
		<-done
		return caseExecResult{TimedOutGo: true}
	case execErr = <-done:
	}

	var metrics model.RunnerMetrics
	if err := json.Unmarshal(bytes.TrimSpace(errBuf.Bytes()), &metrics); err != nil {
		return caseExecResult{
			MetricsErr: err,
			ExecErr:    execErr,
			RawStderr:  errBuf.String(),
		}
	}

	return caseExecResult{
		Stdout:  outBuf.Bytes(),
		Metrics: metrics,
		ExecErr: execErr,
	}
}

func effectiveCaseTimeUs(m model.RunnerMetrics) int64 {
	if m.CpuUs > m.WallUs {
		return m.CpuUs
	}
	return m.WallUs
}
