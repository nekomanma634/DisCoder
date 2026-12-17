package discord

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/fsutil"
	"discoder/internal/model"
)

func resolveContestTypeFromImport(data discordgo.ApplicationCommandInteractionData, meta map[string]string) string {
	for _, opt := range data.Options {
		if opt.Name == "type" {
			if v := strings.TrimSpace(opt.StringValue()); v == "heuristic" || v == "algorithm" {
				return v
			}
		}
	}
	if strings.EqualFold(strings.TrimSpace(meta["contest_type"]), "heuristic") ||
		strings.EqualFold(strings.TrimSpace(meta["heuristic"]), "true") {
		return "heuristic"
	}
	return "algorithm"
}

func (b *Bot) handleImportMD(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	respondEphemeral(s, i, "⏳ ファイルを受信しました。内容を解析しています...")
	if !b.isStaffOrAdmin(user.ID) {
		editEphemeral(s, i, "⛔ 権限がありません。")
		return
	}

	var attachment *discordgo.MessageAttachment
	for _, opt := range data.Options {
		if opt.Name == "file" {
			attachment = data.Resolved.Attachments[opt.Value.(string)]
		}
	}

	if attachment == nil || !strings.HasSuffix(strings.ToLower(attachment.Filename), ".md") {
		editEphemeral(s, i, "エラー: アップロードできるのは `.md` ファイルのみです。")
		return
	}

	tempDir := "temp"
	_ = os.MkdirAll(tempDir, os.ModePerm)
	tempFilePath := filepath.Join(tempDir, fmt.Sprintf("%s_%s", user.ID, attachment.Filename))
	_ = fsutil.DownloadAttachment(attachment.URL, tempFilePath)

	meta, err := fsutil.ParseFrontmatter(tempFilePath)
	if err != nil || len(meta) == 0 {
		_ = os.Remove(tempFilePath)
		editEphemeral(s, i, "❌ エラー: ファイル先頭のメタデータ (--- で囲まれた部分) を読み取れませんでした。")
		return
	}

	docType, docID, docTitle := meta["type"], meta["id"], meta["title"]
	if docID == "" || docTitle == "" {
		_ = os.Remove(tempFilePath)
		editEphemeral(s, i, "❌ エラー: メタデータに必須項目 (`ID`, `Title`) が含まれていません。")
		return
	}

	switch docType {
	case "contest":
		if b.store.IsContestExists(docID) {
			_ = os.Remove(tempFilePath)
			editEphemeral(s, i, fmt.Sprintf("⚠️ コンテスト `%s` は既に存在します。", docID))
			return
		}

		startTimeStr := meta["start_time"]
		endTimeStr := meta["end_time"]
		if startTimeStr == "" || endTimeStr == "" {
			_ = os.Remove(tempFilePath)
			editEphemeral(s, i, "❌ エラー: コンテストには `Start_Time` と `End_Time` の指定が必須です。(例: 2026-11-15 21:00:00)")
			return
		}

		const layout = "2006-01-02 15:04:05"
		startTimeStr = strings.ReplaceAll(startTimeStr, "/", "-")
		endTimeStr = strings.ReplaceAll(endTimeStr, "/", "-")

		loc, _ := time.LoadLocation("Asia/Tokyo")
		startTime, err1 := time.ParseInLocation(layout, startTimeStr, loc)
		endTime, err2 := time.ParseInLocation(layout, endTimeStr, loc)
		if err1 != nil || err2 != nil {
			_ = os.Remove(tempFilePath)
			editEphemeral(s, i, "❌ エラー: 時刻のフォーマットが不正です。`YYYY-MM-DD HH:MM:SS` 形式で記述してください。")
			return
		}

		contestDir := filepath.Join("contests", docID)
		_ = os.MkdirAll(filepath.Join(contestDir, "problems"), os.ModePerm)
		_ = fsutil.MoveFile(tempFilePath, filepath.Join(contestDir, "contest.md"))

		_ = b.store.RegisterContest(docID, docTitle, startTime, endTime)
		contestType := resolveContestTypeFromImport(data, meta)
		_ = b.store.SetContestType(docID, contestType)

		editEphemeral(s, i, fmt.Sprintf("🎉 **コンテストを新規作成しました！**\n\n**ID**: `%s`\n**タイトル**: %s\n**種別**: `%s`\n**期間**: %s 〜 %s",
			docID, docTitle, contestType, startTime.Format("2006/01/02 15:04"), endTime.Format("15:04")))

	case "problem":
		contestID := meta["contestid"]
		if contestID == "" || !b.store.IsContestExists(contestID) {
			_ = os.Remove(tempFilePath)
			editEphemeral(s, i, "❌ エラー: 所属する `ContestID` が未指定か存在しません。")
			return
		}

		problemDir := filepath.Join("contests", contestID, "problems", docID)
		_ = os.MkdirAll(filepath.Join(problemDir, "in"), os.ModePerm)
		_ = os.MkdirAll(filepath.Join(problemDir, "out"), os.ModePerm)
		_ = fsutil.MoveFile(tempFilePath, filepath.Join(problemDir, "statement.md"))

		pCfg := model.ProblemConfig{
			TimeLimit:   2.0,
			MemoryLimit: 1024,
			Score:       100,
		}
		if sVal, err := strconv.Atoi(meta["score"]); err == nil && sVal > 0 {
			pCfg.Score = sVal
		}
		if tVal, err := strconv.ParseFloat(meta["time_limit"], 64); err == nil && tVal > 0 {
			pCfg.TimeLimit = tVal
		}
		if mVal, err := strconv.Atoi(meta["memory_limit"]); err == nil && mVal > 0 {
			pCfg.MemoryLimit = mVal
		}
		_ = fsutil.WriteJSONAtomic(filepath.Join(problemDir, "config.json"), pCfg)

		if !b.store.IsProblemExists(docID) {
			_ = b.store.RegisterProblem(docID, docTitle, user.ID, pCfg.Score)
		}

		editEphemeral(s, i, fmt.Sprintf("✅ **問題をコンテストに追加しました！**\n\n**問題ID**: `%s`\n**タイトル**: %s\n**配点**: %d点", docID, docTitle, pCfg.Score))

	default:
		_ = os.Remove(tempFilePath)
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: 未知のType `%s` です。", docType))
	}
}

func (b *Bot) handleJoinContest(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	u, err := b.store.GetUserByDiscordID(user.ID)
	if err != nil {
		respondEphemeral(s, i, "データベースエラーが発生しました。")
		return
	}
	if u == nil {
		respondEphemeral(s, i, "❌ 未登録です。コンテストに参加するには、先に `/register handle:<希望名>` を実行してください。")
		return
	}

	contestID := data.Options[0].StringValue()
	if !b.store.IsContestExists(contestID) {
		respondEphemeral(s, i, fmt.Sprintf("❌ エラー: コンテスト `%s` は存在しません。", contestID))
		return
	}
	if b.store.IsUserJoinedContest(contestID, user.ID) {
		respondEphemeral(s, i, fmt.Sprintf("⚠️ すでにコンテスト `%s` に参加登録済みです。健闘を祈ります！", contestID))
		return
	}

	joinedAfterEnd := false
	if _, endTime, err := b.store.GetContestTimes(contestID); err == nil && time.Now().After(endTime) {
		joinedAfterEnd = true
	}

	if err := b.store.JoinContest(contestID, user.ID, joinedAfterEnd); err != nil {
		log.Printf("[ERROR] [DB] コンテスト参加登録に失敗 (User: %s, Contest: %s): %v\n", user.ID, contestID, err)
		respondEphemeral(s, i, "サーバーエラー: 参加登録に失敗しました。")
		return
	}

	log.Printf("[INFO] [CONTEST] %s さんがコンテスト %s に参加しました。\n", user.Username, contestID)

	_ = s.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{
			Content: fmt.Sprintf("🎉 **%s** さんがコンテスト `%s` に参加登録しました！", user.Username, contestID),
		},
	})
}

func (b *Bot) handleContestRanking(s *discordgo.Session, i *discordgo.InteractionCreate, data discordgo.ApplicationCommandInteractionData) {
	var contestID string
	mode := "official"
	for _, opt := range data.Options {
		switch opt.Name {
		case "contest":
			contestID = opt.StringValue()
		case "mode":
			mode = opt.StringValue()
		}
	}
	includeUpsolve := mode == "overall"

	if !b.store.IsContestExists(contestID) {
		respondEphemeral(s, i, fmt.Sprintf("❌ エラー: コンテスト `%s` は存在しません。", contestID))
		return
	}

	participants, err := b.store.GetContestRanking(contestID, includeUpsolve)
	if err != nil {
		log.Printf("[ERROR] [DB] ランキング取得に失敗 (Contest: %s): %v\n", contestID, err)
		respondEphemeral(s, i, "サーバーエラー: ランキングの取得に失敗しました。")
		return
	}
	if len(participants) == 0 {
		respondEphemeral(s, i, fmt.Sprintf("ℹ️ コンテスト `%s` にはまだ参加者がいません。\n一番乗りで `/join_contest` してみましょう！", contestID))
		return
	}

	var rankBuilder strings.Builder
	for idx, p := range participants {
		rank := idx + 1
		medal := "🏅"
		switch rank {
		case 1:
			medal = "🥇"
		case 2:
			medal = "🥈"
		case 3:
			medal = "🥉"
		}

		timeStr := "--:--"
		if p.LastAC != nil {
			timeStr = p.LastAC.Local().Format("15:04:05")
		}

		rankBuilder.WriteString(fmt.Sprintf("%s **%d位**: %s `Score: %d` (🕒 %s)\n", medal, rank, p.Handle, p.Score, timeStr))
		if rank >= 30 {
			rankBuilder.WriteString("\n... (以降省略)")
			break
		}
	}

	embed := discordgo.MessageEmbed{
		Title:       fmt.Sprintf("🏆 コンテスト順位表: %s", contestID),
		Color:       0xF1C40F,
		Description: fmt.Sprintf("現在の参加者: **%d** 名\n\n%s", len(participants), rankBuilder.String()),
	}

	_ = s.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{
			Embeds: []*discordgo.MessageEmbed{&embed},
		},
	})
}

func (b *Bot) handlePublishContest(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	respondEphemeral(s, i, "⏳ フロントエンド用のデータ抽出とエクスポートを開始しています...")

	if !b.isStaffOrAdmin(user.ID) {
		editEphemeral(s, i, "⛔ 権限がありません。このコマンドは Admin または Staff 専用です。")
		return
	}

	var contestID string
	for _, opt := range data.Options {
		if opt.Name == "contest" {
			contestID = opt.StringValue()
		}
	}

	if !b.store.IsContestExists(contestID) {
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: コンテスト `%s` は存在しません。", contestID))
		return
	}

	problemCount, err := b.exporter.ExportContest(contestID)
	if err != nil {
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: %v", err))
		return
	}

	successMsg := fmt.Sprintf("✅ **Web向けエクスポート完了！**\n\nコンテスト **`%s`** と内包される **%d問** のデータを抽出しました。\n`meta.json` および `index.json` も更新済みです。", contestID, problemCount)
	editEphemeral(s, i, successMsg)
}

func (b *Bot) handleRecalcRatings(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User) {
	respondEphemeral(s, i, "⏳ Discordプロフィール同期・レーティング再計算・Web出力を実行しています...")

	if !b.isStaffOrAdmin(user.ID) {
		editEphemeral(s, i, "⛔ 権限がありません。このコマンドは Admin または Staff 専用です。")
		return
	}

	if err := b.ratingSvc.SyncAllUserProfilesFromDiscord(s); err != nil {
		log.Printf("[WARN] [PROFILE] 一部プロフィールの同期に失敗しました: %v\n", err)
	}
	if err := b.ratingSvc.RecalculateAllRatings(); err != nil {
		log.Printf("[ERROR] [RATING] レーティング再計算に失敗: %v\n", err)
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: 処理に失敗しました (%v)", err))
		return
	}
	if err := b.exporter.ExportUsers(); err != nil {
		log.Printf("[ERROR] [EXPORT] ユーザーデータ出力に失敗: %v\n", err)
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: 処理に失敗しました (%v)", err))
		return
	}

	editEphemeral(s, i, "✅ **レーティング再計算とユーザーデータのWeb出力が完了しました！**\n📂 出力先: `../frontend/public/users/` (`index.json` および各ユーザーの `{discord_id}.json`)")
}

func (b *Bot) handleSandbox(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	respondEphemeral(s, i, "⏳ サンドボックスの操作を実行中です...")

	if !b.isAdmin(user.ID) {
		editEphemeral(s, i, "⛔ 権限がありません。このコマンドは Admin 専用です。")
		return
	}

	action := data.Options[0].StringValue()

	switch action {
	case "status":
		statusText, exists := b.judgeEngine.SandboxStatus()
		if !exists {
			editEphemeral(s, i, "ℹ️ コンテナ `discoder-sandbox` は現在存在しません。（未作成または削除済み）")
			return
		}
		editEphemeral(s, i, fmt.Sprintf("📊 **サンドボックス詳細ステータス**\n```text\n%s\n```", statusText))

	case "stop":
		b.judgeEngine.StopSandbox()
		editEphemeral(s, i, "✅ サンドボックスコンテナを一時停止しました。")

	case "delete":
		b.judgeEngine.DeleteSandbox()
		editEphemeral(s, i, "🗑️ サンドボックスコンテナを完全に削除しました。\n※次回 `start` 実行時、またはシステム再起動時に初期状態から再構築されます。")

	case "start":
		if b.judgeEngine.SandboxExists() {
			b.judgeEngine.StartExistingSandbox()
			editEphemeral(s, i, "✅ 既存のサンドボックスコンテナを起動しました。")
			return
		}

		editEphemeral(s, i, "⏳ 新規コンテナを作成しています...")
		go b.judgeEngine.BuildNewSandbox(func(msg string) {
			editEphemeral(s, i, msg)
		})
	}
}

func (b *Bot) handleDeleteContest(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	respondEphemeral(s, i, "⏳ コンテストの削除処理を実行しています...")

	if !b.isAdmin(user.ID) {
		editEphemeral(s, i, "⛔ 権限がありません。このコマンドは Admin 専用です。")
		return
	}

	var contestID, confirmID string
	for _, opt := range data.Options {
		switch opt.Name {
		case "contest":
			contestID = strings.TrimSpace(opt.StringValue())
		case "confirm":
			confirmID = strings.TrimSpace(opt.StringValue())
		}
	}

	if !isSafeEntityID(contestID) {
		editEphemeral(s, i, "❌ エラー: 不正なコンテストIDです。")
		return
	}
	if contestID != confirmID {
		editEphemeral(s, i, fmt.Sprintf("⚠️ 確認用IDが一致しません。削除を実行するには `confirm` に `%s` を正確に入力してください。", contestID))
		return
	}
	if !b.store.IsContestExists(contestID) {
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: コンテスト `%s` は存在しません。", contestID))
		return
	}

	// 1. DB からコンテスト・参加者・AC・提出・レート履歴を削除
	hadRating, err := b.store.DeleteContest(contestID)
	if err != nil {
		log.Printf("[ERROR] [DB] コンテスト削除失敗 (%s): %v\n", contestID, err)
		editEphemeral(s, i, fmt.Sprintf("❌ エラー: データベースからの削除に失敗しました (%v)", err))
		return
	}

	// 2. バックエンド側のコンテストディレクトリを削除
	if err := os.RemoveAll(filepath.Join("contests", contestID)); err != nil {
		log.Printf("[WARN] [SYSTEM] contests/%s の削除に失敗: %v\n", contestID, err)
	}

	// 3. フロントエンド公開ディレクトリを削除し、index.json を再生成
	if err := b.exporter.RemoveContestFromWeb(contestID); err != nil {
		log.Printf("[WARN] [EXPORT] Web側コンテスト削除/index.json再生成に失敗 (%s): %v\n", contestID, err)
	}

	// 4. レート計算済みだった場合は全ユーザーのレーティングを再計算して Web 同期
	ratingNote := ""
	if hadRating {
		if err := b.ratingSvc.RecalculateAllRatings(); err != nil {
			log.Printf("[ERROR] [RATING] コンテスト削除後のレート再計算に失敗: %v\n", err)
			ratingNote = "\n⚠️ レート再計算に失敗したため、手動で `/recalc_ratings` を実行してください。"
		} else if err := b.exporter.ExportUsers(); err != nil {
			log.Printf("[ERROR] [EXPORT] コンテスト削除後のユーザーJSON出力に失敗: %v\n", err)
			ratingNote = "\n⚠️ ユーザーJSONの更新に失敗したため、手動で `/recalc_ratings` を実行してください。"
		} else {
			ratingNote = "\n🔄 レート計算済みのコンテストだったため、全ユーザーのレーティングと履歴を再計算・同期しました。"
		}
	}

	log.Printf("[INFO] [SYSTEM] Admin %s がコンテスト %s を削除しました (hadRating=%v)\n", user.Username, contestID, hadRating)
	editEphemeral(s, i, fmt.Sprintf("🗑️ **コンテスト `%s` を削除しました。**\nDBレコード・`contests/%s/`・Web公開データ（`index.json`含む）を更新済みです。%s", contestID, contestID, ratingNote))
}
