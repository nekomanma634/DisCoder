package discord

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os"
	"path/filepath"
	"regexp"
	"strings"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/fsutil"
	"discoder/internal/model"
)

var validProblemIDRegex = regexp.MustCompile(`^[a-zA-Z0-9_]+$`)

func (b *Bot) handleCreateProblem(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	respondEphemeral(s, i, "⏳ 問題の登録処理を開始しています。ファイルのダウンロードと展開中です...")

	if !b.isStaffOrAdmin(user.ID) {
		editEphemeral(s, i, "⛔ 権限がありません。このコマンドは Admin または Staff 専用です。")
		return
	}

	var problemName, problemTitle string
	var mdAtt, zipAtt, configAtt *discordgo.MessageAttachment

	for _, opt := range data.Options {
		switch opt.Name {
		case "name":
			problemName = opt.StringValue()
		case "title":
			problemTitle = opt.StringValue()
		case "statement":
			mdAtt = data.Resolved.Attachments[opt.Value.(string)]
		case "testcases":
			zipAtt = data.Resolved.Attachments[opt.Value.(string)]
		case "config":
			configAtt = data.Resolved.Attachments[opt.Value.(string)]
		}
	}

	if !validProblemIDRegex.MatchString(problemName) {
		editEphemeral(s, i, "エラー: 問題ID (`name`) は半角英数字とアンダースコア(_)のみ使用可能です。")
		return
	}
	if b.store.IsProblemExists(problemName) {
		editEphemeral(s, i, fmt.Sprintf("エラー: 問題ID `%s` は既に登録されています。", problemName))
		return
	}

	baseDir := filepath.Join("problems", problemName)
	_ = os.MkdirAll(baseDir, os.ModePerm)

	_ = fsutil.DownloadAttachment(mdAtt.URL, filepath.Join(baseDir, "statement.md"))
	zipPath := filepath.Join(baseDir, "testcases.zip")
	_ = fsutil.DownloadAttachment(zipAtt.URL, zipPath)
	_ = fsutil.Unzip(zipPath, baseDir)
	_ = os.Remove(zipPath)

	var pConfig model.ProblemConfig
	configPath := filepath.Join(baseDir, "config.json")
	if configAtt != nil && strings.HasSuffix(strings.ToLower(configAtt.Filename), ".json") {
		_ = fsutil.DownloadAttachment(configAtt.URL, configPath)
		if configData, err := os.ReadFile(configPath); err == nil {
			_ = json.Unmarshal(configData, &pConfig)
		}
	}

	if pConfig.TimeLimit <= 0 {
		pConfig.TimeLimit = 2.0
	}
	if pConfig.MemoryLimit <= 0 {
		pConfig.MemoryLimit = 1024
	}
	if pConfig.Score <= 0 {
		pConfig.Score = 100
	}

	_ = fsutil.WriteJSONAtomic(configPath, pConfig)

	inDir := filepath.Join(baseDir, "in")
	outDir := filepath.Join(baseDir, "out")
	if _, err := os.Stat(inDir); os.IsNotExist(err) {
		entries, _ := os.ReadDir(baseDir)
		for _, e := range entries {
			if e.IsDir() && e.Name() != "in" && e.Name() != "out" {
				nestedIn := filepath.Join(baseDir, e.Name(), "in")
				nestedOut := filepath.Join(baseDir, e.Name(), "out")
				if _, errIn := os.Stat(nestedIn); errIn == nil {
					_ = os.Rename(nestedIn, inDir)
					_ = os.Rename(nestedOut, outDir)
					_ = os.RemoveAll(filepath.Join(baseDir, e.Name()))
					break
				}
			}
		}
	}

	if err := b.store.RegisterProblem(problemName, problemTitle, user.ID, pConfig.Score); err != nil {
		editEphemeral(s, i, "エラー: データベースへの登録に失敗しました。")
		return
	}

	log.Printf("[INFO] [SYSTEM] 問題 %s が作成されました。配点: %d点\n", problemName, pConfig.Score)
	successMsg := fmt.Sprintf("✅ **問題の登録が完了しました！**\n\n**問題ID**: `%s`\n**表示名**: %s\n**配点**: %d点\n\nディレクトリ (`problems/%s/`) に展開されました。",
		problemName, problemTitle, pConfig.Score, problemName)
	editEphemeral(s, i, successMsg)
}

func (b *Bot) handleCreateHeuristicProblem(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	if !b.isStaffOrAdmin(user.ID) {
		respondEphemeral(s, i, "権限エラー: このコマンドは Admin / Staff のみ実行できます。")
		return
	}

	var problemID, title, scoreMode string
	var statementAtt, testcasesAtt, scorerAtt, configAtt *discordgo.MessageAttachment

	for _, opt := range data.Options {
		switch opt.Name {
		case "name":
			problemID = strings.TrimSpace(opt.StringValue())
		case "title":
			title = strings.TrimSpace(opt.StringValue())
		case "score_mode":
			scoreMode = opt.StringValue()
		case "statement":
			statementAtt = data.Resolved.Attachments[opt.Value.(string)]
		case "testcases":
			testcasesAtt = data.Resolved.Attachments[opt.Value.(string)]
		case "scorer":
			scorerAtt = data.Resolved.Attachments[opt.Value.(string)]
		case "config":
			configAtt = data.Resolved.Attachments[opt.Value.(string)]
		}
	}

	if problemID == "" || strings.ContainsAny(problemID, `/\. `) {
		respondEphemeral(s, i, "❌ エラー: 問題IDには半角英数字・アンダースコア・ハイフンのみ使用できます。")
		return
	}
	if statementAtt == nil || testcasesAtt == nil || scorerAtt == nil {
		respondEphemeral(s, i, "❌ エラー: 問題文・テストケース・Scorer の添付が不足しています。")
		return
	}

	scorerExt := filepath.Ext(scorerAtt.Filename)
	if _, ok := b.cfg.Languages[scorerExt]; !ok {
		respondEphemeral(s, i, fmt.Sprintf("❌ エラー: Scorer の拡張子 `%s` は languages.json に未登録です。", scorerExt))
		return
	}

	_ = s.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseDeferredChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{Flags: discordgo.MessageFlagsEphemeral},
	})
	reply := func(msg string) {
		_, _ = s.FollowupMessageCreate(i.Interaction, true, &discordgo.WebhookParams{
			Content: msg,
			Flags:   discordgo.MessageFlagsEphemeral,
		})
	}

	stmtBytes, err := fsutil.DownloadBytes(statementAtt.URL)
	if err != nil {
		reply("❌ 問題文のダウンロードに失敗しました。")
		return
	}
	zipBytes, err := fsutil.DownloadBytes(testcasesAtt.URL)
	if err != nil {
		reply("❌ テストケース(.zip)のダウンロードに失敗しました。")
		return
	}
	scorerBytes, err := fsutil.DownloadBytes(scorerAtt.URL)
	if err != nil {
		reply("❌ Scorer のダウンロードに失敗しました。")
		return
	}

	cfg := model.HeuristicConfigMeta{
		ProblemType:    "heuristic",
		ScoreMode:      scoreMode,
		RelativeScale:  1000000000,
		PartialScoring: false,
		ScorerFile:     "scorer" + scorerExt,
		TimeLimit:      2.0,
		MemoryLimit:    1024,
	}
	if configAtt != nil {
		if cfgBytes, err := fsutil.DownloadBytes(configAtt.URL); err == nil {
			_ = json.Unmarshal(cfgBytes, &cfg)
		}
	}
	cfg.ProblemType = "heuristic"
	cfg.ScoreMode = scoreMode
	cfg.ScorerFile = "scorer" + scorerExt
	if cfg.TimeLimit <= 0 {
		cfg.TimeLimit = 2.0
	}
	if cfg.MemoryLimit <= 0 {
		cfg.MemoryLimit = 1024
	}
	if cfg.RelativeScale <= 0 {
		cfg.RelativeScale = 1000000000
	}

	probDir := filepath.Join("problems", problemID)
	inDir := filepath.Join(probDir, "in")
	_ = os.RemoveAll(inDir)
	if err := os.MkdirAll(inDir, os.ModePerm); err != nil {
		reply("❌ 問題ディレクトリの作成に失敗しました。")
		return
	}

	if err := os.WriteFile(filepath.Join(probDir, "statement.md"), stmtBytes, 0644); err != nil {
		reply("❌ statement.md の保存に失敗しました。")
		return
	}
	if err := os.WriteFile(filepath.Join(probDir, cfg.ScorerFile), scorerBytes, 0644); err != nil {
		reply("❌ Scorer の保存に失敗しました。")
		return
	}
	if err := fsutil.WriteJSONAtomic(filepath.Join(probDir, "config.json"), cfg); err != nil {
		reply("❌ config.json の保存に失敗しました。")
		return
	}

	zr, err := zip.NewReader(bytes.NewReader(zipBytes), int64(len(zipBytes)))
	if err != nil {
		reply("❌ testcases.zip の展開に失敗しました。")
		return
	}

	caseCount := 0
	for _, f := range zr.File {
		if f.FileInfo().IsDir() || strings.HasPrefix(f.Name, "__MACOSX") {
			continue
		}
		base := filepath.Base(f.Name)
		if strings.HasPrefix(base, ".") {
			continue
		}
		ext := strings.ToLower(filepath.Ext(base))
		if ext != ".in" && ext != ".txt" {
			continue
		}
		rc, err := f.Open()
		if err != nil {
			continue
		}
		content, err := io.ReadAll(rc)
		rc.Close()
		if err != nil {
			continue
		}
		if err := os.WriteFile(filepath.Join(inDir, base), content, 0644); err == nil {
			caseCount++
		}
	}

	if caseCount == 0 {
		reply("❌ エラー: testcases.zip 内に `.in` または `.txt` の入力ファイルが見つかりませんでした。")
		return
	}

	if err := b.store.UpsertHeuristicProblem(problemID, title, user.ID, scoreMode); err != nil {
		reply(fmt.Sprintf("❌ DB登録に失敗しました: %v", err))
		return
	}

	reply(fmt.Sprintf(
		"✅ ヒューリスティック問題を作成しました！\n- 問題ID: `%s`\n- タイトル: %s\n- スコア方式: `%s`\n- Scorer: `%s`\n- 入力ケース数: `%d` 件\n- 制限: `%.1fs` / `%dMB`（部分点有効: `%v`）\n\n次に `/test_problem` で想定解の採点を検証し、`/add_problem` でコンテストへ追加してください。",
		problemID, title, scoreMode, cfg.ScorerFile, caseCount, cfg.TimeLimit, cfg.MemoryLimit, cfg.PartialScoring,
	))
}

func (b *Bot) handleListProblems(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User) {
	if !b.isStaffOrAdmin(user.ID) {
		respondEphemeral(s, i, "⛔ 権限がありません。このコマンドは Admin または Staff 専用です。")
		return
	}

	problems, err := b.store.GetProblemList()
	if err != nil {
		respondEphemeral(s, i, "データベースエラーが発生しました。")
		return
	}
	if len(problems) == 0 {
		respondEphemeral(s, i, "現在、登録されている問題はありません。")
		return
	}

	embed := discordgo.MessageEmbed{
		Title:       "📚 登録済みの問題一覧",
		Color:       0x3498DB,
		Description: fmt.Sprintf("現在 **%d** 問がプールに登録されています。\n", len(problems)),
	}

	for _, p := range problems {
		field := &discordgo.MessageEmbedField{
			Name:   fmt.Sprintf("ID: `%s`", p.Name),
			Value:  fmt.Sprintf("**%s** (配点: %d点)\n登録日: %s", p.Title, p.Score, p.CreatedAt.Format("2006/01/02")),
			Inline: false,
		}
		embed.Fields = append(embed.Fields, field)
		if len(embed.Fields) >= 25 {
			embed.Description += "\n※表示上限(25件)に達したため、古い問題は省略されています。"
			break
		}
	}

	_ = s.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{
			Embeds: []*discordgo.MessageEmbed{&embed},
			Flags:  discordgo.MessageFlagsEphemeral,
		},
	})
}

func (b *Bot) handleAddProblem(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	respondEphemeral(s, i, "⏳ 問題のコピー処理を実行中です...")

	if !b.isStaffOrAdmin(user.ID) {
		editEphemeral(s, i, "⛔ 権限がありません。このコマンドは Admin または Staff 専用です。")
		return
	}

	var problemID, contestID string
	for _, opt := range data.Options {
		switch opt.Name {
		case "problem":
			problemID = opt.StringValue()
		case "contest":
			contestID = opt.StringValue()
		}
	}

	if !b.store.IsProblemExists(problemID) {
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: 問題 `%s` はデータベースに登録されていません。", problemID))
		return
	}
	if !b.store.IsContestExists(contestID) {
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: コンテスト `%s` は存在しません。", contestID))
		return
	}

	srcPath := filepath.Join("problems", problemID)
	dstPath := filepath.Join("contests", contestID, "problems", problemID)

	if _, err := os.Stat(srcPath); os.IsNotExist(err) {
		editEphemeral(s, i, fmt.Sprintf("⚠️ フォルダ `%s` が見つかりません。直接削除された可能性があります。", srcPath))
		return
	}
	if _, err := os.Stat(dstPath); err == nil {
		editEphemeral(s, i, fmt.Sprintf("⚠️ 指定されたコンテストには、すでに `%s` というIDの問題が追加されています。", problemID))
		return
	}

	if err := fsutil.CopyDir(srcPath, dstPath); err != nil {
		log.Printf("[ERROR] [SYSTEM] 問題フォルダのコピーに失敗 (%s -> %s): %v\n", srcPath, dstPath, err)
		editEphemeral(s, i, "サーバーエラー: フォルダのコピーに失敗しました。")
		return
	}

	log.Printf("[INFO] [SYSTEM] 問題 %s をコンテスト %s にコピーしました。\n", problemID, contestID)
	editEphemeral(s, i, fmt.Sprintf("✅ **問題のコンテストへの追加が完了しました！**\n\n**問題ID**: `%s`\n**追加先**: コンテスト `%s`\n\n元の問題(`problems/`)はそのまま残っているため、他のコンテストでも再利用可能です。", problemID, contestID))
}

func (b *Bot) handleDeleteProblem(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	respondEphemeral(s, i, "⏳ 問題の削除処理を実行しています...")

	if !b.isAdmin(user.ID) {
		editEphemeral(s, i, "⛔ 権限がありません。このコマンドは Admin 専用です。")
		return
	}

	var problemID, confirmID, contestID string
	for _, opt := range data.Options {
		switch opt.Name {
		case "problem":
			problemID = strings.TrimSpace(opt.StringValue())
		case "confirm":
			confirmID = strings.TrimSpace(opt.StringValue())
		case "contest":
			contestID = strings.TrimSpace(opt.StringValue())
		}
	}

	if !isSafeEntityID(problemID) {
		editEphemeral(s, i, "❌ エラー: 不正な問題IDです。")
		return
	}
	if problemID != confirmID {
		editEphemeral(s, i, fmt.Sprintf("⚠️ 確認用IDが一致しません。削除を実行するには `confirm` に `%s` を正確に入力してください。", problemID))
		return
	}

	// ケース 1: コンテスト指定あり -> そのコンテスト内からのみ問題を除外
	if contestID != "" {
		if !isSafeEntityID(contestID) || !b.store.IsContestExists(contestID) {
			editEphemeral(s, i, fmt.Sprintf("❌ エラー: コンテスト `%s` は存在しません。", contestID))
			return
		}

		targetDir := filepath.Join("contests", contestID, "problems", problemID)
		if _, err := os.Stat(targetDir); os.IsNotExist(err) {
			editEphemeral(s, i, fmt.Sprintf("❌ エラー: コンテスト `%s` 内に問題 `%s` が見つかりません。", contestID, problemID))
			return
		}

		hadRating, err := b.store.RemoveProblemFromContest(contestID, problemID)
		if err != nil {
			log.Printf("[ERROR] [DB] コンテスト内問題の削除失敗 (%s/%s): %v\n", contestID, problemID, err)
			editEphemeral(s, i, fmt.Sprintf("❌ エラー: データベースの更新に失敗しました (%v)", err))
			return
		}

		if err := os.RemoveAll(targetDir); err != nil {
			log.Printf("[WARN] [SYSTEM] %s の削除に失敗: %v\n", targetDir, err)
		}

		if err := b.exporter.RemoveContestProblemFromWeb(contestID, problemID); err != nil {
			log.Printf("[WARN] [EXPORT] Web側の問題削除反映に失敗 (%s/%s): %v\n", contestID, problemID, err)
		}

		ratingNote := ""
		if hadRating {
			if err := b.ratingSvc.RecalculateAllRatings(); err != nil {
				log.Printf("[ERROR] [RATING] 問題除外後のレート再計算に失敗: %v\n", err)
				ratingNote = "\n⚠️ レート再計算に失敗したため、手動で `/recalc_ratings` を実行してください。"
			} else if err := b.exporter.ExportUsers(); err != nil {
				log.Printf("[ERROR] [EXPORT] 問題除外後のユーザーJSON出力に失敗: %v\n", err)
				ratingNote = "\n⚠️ ユーザーJSONの更新に失敗したため、手動で `/recalc_ratings` を実行してください。"
			} else {
				ratingNote = "\n🔄 レート計算済みのコンテストだったため、レーティングを再計算・同期しました。"
			}
		}

		log.Printf("[INFO] [SYSTEM] Admin %s がコンテスト %s から問題 %s を削除しました。\n", user.Username, contestID, problemID)
		editEphemeral(s, i, fmt.Sprintf("🗑️ **コンテスト `%s` から問題 `%s` を除外しました。**\n該当問題の提出・AC記録を削除し、順位表・公開データを更新しました。（問題プール `problems/%s/` は維持されます）%s", contestID, problemID, problemID, ratingNote))
		return
	}

	// ケース 2: コンテスト未指定 -> 問題プールから削除
	if !b.store.IsProblemExists(problemID) {
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: 問題 `%s` は問題プールに登録されていません。", problemID))
		return
	}

	if err := b.store.DeleteProblemFromPool(problemID); err != nil {
		log.Printf("[ERROR] [DB] 問題プールからの削除失敗 (%s): %v\n", problemID, err)
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: データベースからの削除に失敗しました (%v)", err))
		return
	}

	if err := os.RemoveAll(filepath.Join("problems", problemID)); err != nil {
		log.Printf("[WARN] [SYSTEM] problems/%s の削除に失敗: %v\n", problemID, err)
	}

	log.Printf("[INFO] [SYSTEM] Admin %s が問題プールから問題 %s を削除しました。\n", user.Username, problemID)
	editEphemeral(s, i, fmt.Sprintf("🗑️ **問題プールから問題 `%s` を削除しました。**\n`problems` テーブルおよび `problems/%s/` を削除しました。\n※すでに別コンテストへ `/add_problem` でコピー済みの問題も消す場合は、`contest` オプションを指定して再実行してください。", problemID, problemID))
}
