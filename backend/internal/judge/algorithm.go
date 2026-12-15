package judge

import (
	"encoding/json"
	"fmt"
	"log"
	"math"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"time"

	"discoder/internal/model"
)

func (e *Engine) runAlgorithmJudge(sub model.Submission, problemDir string) (string, string, *model.HeuristicJudgeResult) {
	ext := filepath.Ext(sub.Filename)
	inDir := filepath.Join(problemDir, "in")
	outDir := filepath.Join(problemDir, "out")

	inFiles, err := os.ReadDir(inDir)
	if err != nil {
		log.Printf("[ERROR] [JUDGE] テストケース(in)が見つかりません。パス: %s, 詳細: %v\n", inDir, err)
		return "IE (Internal Error)", "", nil
	}

	langConfig, ok := e.cfg.Languages[ext]
	if !ok {
		log.Printf("[WARN] [JUDGE] 未対応の言語での提出: %s (ユーザー: %s)\n", ext, sub.Username)
		return "CE (未対応の言語)", "", nil
	}

	subWorkDir := fmt.Sprintf("/tmp/sub_%d_%s", time.Now().UnixNano(), sub.UserID)
	_ = exec.Command("docker", "exec", e.cfg.SandboxContainerName, "mkdir", "-p", subWorkDir).Run()
	defer exec.Command("docker", "exec", e.cfg.SandboxContainerName, "rm", "-rf", subWorkDir).Run()

	runCmd, compileErr, compiled := e.compileInSandbox(langConfig, sub.FilePath, subWorkDir)
	if !compiled {
		log.Printf("[ERROR] [JUDGE] CE: %s さんの提出 (問題: %s)\n--- コンパイルエラー詳細 ---\n%s\n--------------------------\n", sub.Username, sub.ProblemID, compileErr)
		return "CE (コンパイルエラー)", fmt.Sprintf("```text\n%s\n```", compileErr), nil
	}

	var pConfig model.ProblemConfig
	if configData, err := os.ReadFile(filepath.Join(problemDir, "config.json")); err == nil {
		_ = json.Unmarshal(configData, &pConfig)
	}
	if pConfig.TimeLimit <= 0 {
		pConfig.TimeLimit = 2.0
	}
	if pConfig.MemoryLimit <= 0 {
		pConfig.MemoryLimit = 1024
	}

	timeLimitMs := int64(math.Round(pConfig.TimeLimit * 1000))
	memoryLimitKB := int64(pConfig.MemoryLimit) * 1024
	goTimeout := time.Duration(timeLimitMs)*time.Millisecond + 5*time.Second
	runArgs := buildRunArgs(runCmd)

	var detailLines []string
	var maxTimeUs int64
	var maxMemoryKB int64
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
			return "IE (Internal Error)", "", nil
		}
		expectedOutput := strings.TrimSpace(string(expectedOutputBytes))
		containerInPath := "/host/" + strings.TrimPrefix(filepath.ToSlash(inPath), "/")

		res := e.execCaseInSandbox(containerInPath, timeLimitMs, memoryLimitKB, goTimeout, runArgs)
		if res.StartErr != nil {
			log.Printf("[ERROR] [JUDGE] docker exec 起動失敗: %v\n", res.StartErr)
			return "IE (ジャッジ起動エラー)", "", nil
		}
		if res.TimedOutGo {
			log.Printf("[JUDGE] [CASE] %s (問題: %s, %s) -> IE (Go監視タイムアウト)", sub.Username, sub.ProblemID, baseName)
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (監視タイムアウト)", baseName))
			return "IE (ジャッジシステム遅延エラー)", FormatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines), nil
		}
		if res.MetricsErr != nil {
			log.Printf("[ERROR] [JUDGE] ランナー出力解析失敗: err=%v, execErr=%v, stderr=%q\n", res.MetricsErr, res.ExecErr, res.RawStderr)
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (計測失敗)", baseName))
			return "IE (計測エラー)", FormatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines), nil
		}

		caseTimeUs := effectiveCaseTimeUs(res.Metrics)
		if caseTimeUs > maxTimeUs {
			maxTimeUs = caseTimeUs
		}
		if res.Metrics.MemKB > maxMemoryKB {
			maxMemoryKB = res.Metrics.MemKB
		}

		timeLabel := FormatExecTime(caseTimeUs)
		memMb := float64(res.Metrics.MemKB) / 1024.0

		switch res.Metrics.Status {
		case "IE":
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE", baseName))
			return "IE (ジャッジ内部エラー)", FormatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines), nil
		case "TLE":
			detailLines = append(detailLines, fmt.Sprintf("`%s`: ⏳ TLE (%s, %.1f MB)", baseName, timeLabel, memMb))
			return "TLE (実行時間制限超過)", FormatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines), nil
		case "MLE":
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💥 MLE (%s, %.1f MB)", baseName, timeLabel, memMb))
			return "MLE (メモリ制限超過)", FormatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines), nil
		case "RE":
			detailLines = append(detailLines, fmt.Sprintf("`%s`: ⚠️ RE (%s, %.1f MB)", baseName, timeLabel, memMb))
			return "RE (実行時エラー)", FormatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines), nil
		}

		actualOutput := strings.TrimSpace(string(res.Stdout))
		if actualOutput != expectedOutput {
			detailLines = append(detailLines, fmt.Sprintf("`%s`: ❌ WA (%s, %.1f MB)", baseName, timeLabel, memMb))
			allAC = false
			break
		}

		detailLines = append(detailLines, fmt.Sprintf("`%s`: ✅ AC (%s, %.1f MB)", baseName, timeLabel, memMb))
	}

	if allAC {
		return "AC (正解)", FormatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines), nil
	}
	return "WA (不正解)", FormatDetails(maxTimeUs, maxMemoryKB, pConfig.TimeLimit, pConfig.MemoryLimit, detailLines), nil
}
