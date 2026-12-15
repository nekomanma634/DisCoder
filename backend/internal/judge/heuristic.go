package judge

import (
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

	"discoder/internal/model"
)

type scorerJSONOutput struct {
	Score   float64 `json:"score"`
	Valid   *bool   `json:"valid,omitempty"`
	Message string  `json:"message,omitempty"`
}

// ParseScorerOutput は Scorer の標準出力（JSON / "Score = ..." / 数値行）をパースする。
func ParseScorerOutput(stdout string) (float64, string, bool, error) {
	trimmed := strings.TrimSpace(stdout)
	if trimmed == "" {
		return 0, "Scorer出力が空です", false, fmt.Errorf("empty scorer output")
	}

	if strings.HasPrefix(trimmed, "{") {
		var js scorerJSONOutput
		if err := json.Unmarshal([]byte(trimmed), &js); err != nil {
			return 0, "Scorer JSON解析失敗", false, err
		}
		valid := true
		if js.Valid != nil {
			valid = *js.Valid
		}
		if math.IsNaN(js.Score) || math.IsInf(js.Score, 0) {
			return 0, "不正なスコア値", false, fmt.Errorf("invalid float")
		}
		return js.Score, js.Message, valid, nil
	}

	lines := strings.Split(trimmed, "\n")
	for i := len(lines) - 1; i >= 0; i-- {
		line := strings.TrimSpace(lines[i])
		if line == "" {
			continue
		}
		lower := strings.ToLower(line)
		numPart := line
		if strings.HasPrefix(lower, "score") {
			if idx := strings.IndexAny(line, "=:"); idx != -1 {
				numPart = strings.TrimSpace(line[idx+1:])
			}
		}
		fields := strings.Fields(numPart)
		if len(fields) > 0 {
			if val, err := strconv.ParseFloat(fields[0], 64); err == nil && !math.IsNaN(val) && !math.IsInf(val, 0) {
				return val, "", true, nil
			}
		}
	}

	return 0, "スコア数値を読み取れませんでした", false, fmt.Errorf("no numeric score in %q", trimmed)
}

func (e *Engine) runHeuristicJudge(sub model.Submission, problemDir string, cfg model.HeuristicConfigMeta) (string, string, *model.HeuristicJudgeResult) {
	inDir := filepath.Join(problemDir, "in")
	inFiles, err := os.ReadDir(inDir)
	if err != nil {
		log.Printf("[ERROR] [JUDGE] テストケース(in)が見つかりません: %s (%v)\n", inDir, err)
		return "IE (Internal Error)", "", &model.HeuristicJudgeResult{Valid: false}
	}

	ext := filepath.Ext(sub.Filename)
	langConfig, ok := e.cfg.Languages[ext]
	if !ok {
		return "CE (未対応の言語)", "", &model.HeuristicJudgeResult{Valid: false}
	}

	if cfg.ScorerFile == "" {
		return "IE (Scorer未設定)", "", &model.HeuristicJudgeResult{Valid: false}
	}
	scorerHostPath := filepath.Join(problemDir, cfg.ScorerFile)
	if _, err := os.Stat(scorerHostPath); err != nil {
		return "IE (Scorerファイル不在)", "", &model.HeuristicJudgeResult{Valid: false}
	}
	scorerExt := filepath.Ext(cfg.ScorerFile)
	scorerLang, ok := e.cfg.Languages[scorerExt]
	if !ok {
		return "IE (Scorer言語未対応)", "", &model.HeuristicJudgeResult{Valid: false}
	}

	runID := fmt.Sprintf("%d_%s", time.Now().UnixNano(), sub.UserID)
	subWorkDir := "/tmp/sub_" + runID
	scorerWorkDir := "/tmp/scorer_" + runID
	hostTmpOutDir := filepath.Join("tmp_judge", runID)
	_ = os.MkdirAll(hostTmpOutDir, os.ModePerm)
	defer os.RemoveAll(hostTmpOutDir)

	_ = exec.Command("docker", "exec", e.cfg.SandboxContainerName, "mkdir", "-p", subWorkDir, scorerWorkDir).Run()
	defer exec.Command("docker", "exec", e.cfg.SandboxContainerName, "rm", "-rf", subWorkDir, scorerWorkDir).Run()

	// 1. 提出コードのコンパイル
	runCmd, compileErr, compiled := e.compileInSandbox(langConfig, sub.FilePath, subWorkDir)
	if !compiled {
		return "CE (コンパイルエラー)", fmt.Sprintf("```text\n%s\n```", compileErr), &model.HeuristicJudgeResult{Valid: false}
	}

	// 2. Scorer のコンパイル
	scorerRunCmd, scorerCompileErr, scorerCompiled := e.compileInSandbox(scorerLang, scorerHostPath, scorerWorkDir)
	if !scorerCompiled {
		log.Printf("[ERROR] [JUDGE] Scorer コンパイル失敗 (%s): %s\n", sub.ProblemID, scorerCompileErr)
		return "IE (Scorerコンパイルエラー)", "", &model.HeuristicJudgeResult{Valid: false}
	}

	runArgs := buildRunArgs(runCmd)
	timeLimitMs := int64(math.Round(cfg.TimeLimit * 1000))
	memoryLimitKB := int64(cfg.MemoryLimit) * 1024
	goTimeout := time.Duration(timeLimitMs)*time.Millisecond + 5*time.Second

	caseScores := make(map[string]float64)
	var detailLines []string
	var maxTimeUs int64
	var maxMemoryKB int64
	var totalRawScore float64
	var firstErrorStatus string
	acCount := 0
	totalCases := 0

	// 3. 各テストケースを実行・採点
	for _, file := range inFiles {
		if file.IsDir() {
			continue
		}
		fExt := strings.ToLower(filepath.Ext(file.Name()))
		if fExt != ".in" && fExt != ".txt" {
			continue
		}
		totalCases++

		baseName := strings.TrimSuffix(file.Name(), filepath.Ext(file.Name()))
		inPath := filepath.Join(inDir, file.Name())
		containerInPath := "/host/" + strings.TrimPrefix(filepath.ToSlash(inPath), "/")

		res := e.execCaseInSandbox(containerInPath, timeLimitMs, memoryLimitKB, goTimeout, runArgs)
		if res.StartErr != nil {
			firstErrorStatus = "IE"
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE", baseName))
			continue
		}
		if res.TimedOutGo {
			if firstErrorStatus == "" {
				firstErrorStatus = "IE"
			}
			caseScores[baseName] = 0
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (監視タイムアウト)", baseName))
			continue
		}
		if res.MetricsErr != nil {
			if firstErrorStatus == "" {
				firstErrorStatus = "IE"
			}
			caseScores[baseName] = 0
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (計測失敗)", baseName))
			continue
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

		if res.Metrics.Status != "OK" {
			if firstErrorStatus == "" {
				firstErrorStatus = res.Metrics.Status
			}
			caseScores[baseName] = 0
			icon := "⚠️"
			if res.Metrics.Status == "TLE" {
				icon = "⏳"
			} else if res.Metrics.Status == "MLE" {
				icon = "💥"
			}
			detailLines = append(detailLines, fmt.Sprintf("`%s`: %s %s (%s, %.1f MB)", baseName, icon, res.Metrics.Status, timeLabel, memMb))
			continue
		}

		hostOutPath := filepath.Join(hostTmpOutDir, baseName+".out")
		if err := os.WriteFile(hostOutPath, res.Stdout, 0644); err != nil {
			if firstErrorStatus == "" {
				firstErrorStatus = "IE"
			}
			caseScores[baseName] = 0
			detailLines = append(detailLines, fmt.Sprintf("`%s`: 💀 IE (出力保存失敗)", baseName))
			continue
		}
		containerOutPath := "/host/" + strings.TrimPrefix(filepath.ToSlash(hostOutPath), "/")

		scoreShell := fmt.Sprintf("timeout 10 %s %q %q", scorerRunCmd, containerInPath, containerOutPath)
		scoreCmd := exec.Command("docker", "exec", e.cfg.SandboxContainerName, "sh", "-c", scoreShell)
		var scoreOut, scoreErr bytes.Buffer
		scoreCmd.Stdout = &scoreOut
		scoreCmd.Stderr = &scoreErr

		if err := scoreCmd.Run(); err != nil {
			if firstErrorStatus == "" {
				firstErrorStatus = "WA"
			}
			caseScores[baseName] = 0
			reason := strings.TrimSpace(scoreErr.String())
			if reason == "" {
				reason = strings.TrimSpace(scoreOut.String())
			}
			if len([]rune(reason)) > 60 {
				reason = string([]rune(reason)[:60]) + "..."
			}
			if reason != "" {
				detailLines = append(detailLines, fmt.Sprintf("`%s`: ❌ WA (%s, %.1f MB) - %s", baseName, timeLabel, memMb, reason))
			} else {
				detailLines = append(detailLines, fmt.Sprintf("`%s`: ❌ WA (%s, %.1f MB)", baseName, timeLabel, memMb))
			}
			continue
		}

		scoreVal, msg, valid, parseErr := ParseScorerOutput(scoreOut.String())
		if parseErr != nil || !valid {
			if firstErrorStatus == "" {
				firstErrorStatus = "WA"
			}
			caseScores[baseName] = 0
			detailLines = append(detailLines, fmt.Sprintf("`%s`: ❌ WA (%s, %.1f MB) %s", baseName, timeLabel, memMb, msg))
			continue
		}

		acCount++
		caseScores[baseName] = scoreVal
		totalRawScore += scoreVal
		line := fmt.Sprintf("`%s`: ✅ **%.0f** (%s, %.1f MB)", baseName, scoreVal, timeLabel, memMb)
		if msg != "" {
			line += " `" + msg + "`"
		}
		detailLines = append(detailLines, line)
	}

	if totalCases == 0 {
		return "IE (テストケース0件)", "", &model.HeuristicJudgeResult{Valid: false}
	}

	isSubmissionValid := (acCount == totalCases) || (cfg.PartialScoring && acCount > 0)

	var verdict string
	if acCount == totalCases {
		verdict = fmt.Sprintf("AC (Score: %.0f)", totalRawScore)
	} else if cfg.PartialScoring && acCount > 0 {
		verdict = fmt.Sprintf("Partial AC (%d/%d, Score: %.0f)", acCount, totalCases, totalRawScore)
	} else {
		verdict = fmt.Sprintf("%s (%d/%d AC)", firstErrorStatus, acCount, totalCases)
	}

	header := fmt.Sprintf("🎯 **スコア合計**: `%.0f`（集計方式: `%s` / AC: `%d/%d`）\n", totalRawScore, cfg.ScoreMode, acCount, totalCases)
	details := header + FormatDetails(maxTimeUs, maxMemoryKB, cfg.TimeLimit, cfg.MemoryLimit, detailLines)

	return verdict, details, &model.HeuristicJudgeResult{
		Valid:         isSubmissionValid,
		TotalRawScore: totalRawScore,
		CaseScores:    caseScores,
	}
}
