package discord

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/fsutil"
	"discoder/internal/model"
)

func (b *Bot) handleSubmit(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	dmChannel, err := s.UserChannelCreate(user.ID)
	if err != nil {
		log.Println("DMチャンネル作成エラー:", err)
		respondEphemeral(s, i, "❌ エラー: DMチャンネルの作成に失敗しました。サーバーメンバーからのDM受信を許可してください。")
		return
	}
	dmChannelID := dmChannel.ID

	respondEphemeral(s, i, "提出処理を開始しました。以降の通知はDMを確認してください！")

	_, isReg, err := b.store.GetUserRole(user.ID)
	if err != nil || !isReg {
		_, _ = s.ChannelMessageSend(dmChannelID, "❌ エラー: 先に `/register` を実行してシステムに登録してください。")
		return
	}

	var problemID, contestID string
	var attachment *discordgo.MessageAttachment

	for _, opt := range data.Options {
		switch opt.Name {
		case "problem":
			problemID = opt.StringValue()
		case "file":
			attachment = data.Resolved.Attachments[opt.Value.(string)]
		case "contest":
			contestID = opt.StringValue()
		}
	}

	if contestID == "" {
		_, _ = s.ChannelMessageSend(dmChannelID, "❌ エラー: 提出先のコンテストIDが指定されていません。")
		return
	}
	if !b.store.IsProblemExists(problemID) {
		_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("エラー: 問題ID `%s` はデータベースに存在しません。", problemID))
		return
	}
	if !b.store.IsContestExists(contestID) {
		_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("エラー: コンテスト `%s` は存在しません。", contestID))
		return
	}

	startTime, endTime, err := b.store.GetContestTimes(contestID)
	if err != nil {
		_, _ = s.ChannelMessageSend(dmChannelID, "エラー: コンテスト期間の取得に失敗しました。")
		return
	}

	now := time.Now()
	if now.Before(startTime) {
		_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("⚠️ 提出却下: コンテスト `%s` はまだ開始していません。\n開始予定時刻: %s\n（※Adminによる事前検証は `/test_problem` を使用してください）", contestID, startTime.Format("2006/01/02 15:04:05")))
		return
	}

	isUpsolve := now.After(endTime)
	if !isUpsolve {
		if !b.store.IsUserJoinedContest(contestID, user.ID) {
			_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("エラー: コンテスト `%s` に参加登録していません。先に `/join_contest` を実行してください。", contestID))
			return
		}
	} else {
		if !b.store.IsUserJoinedContest(contestID, user.ID) {
			if err := b.store.JoinContest(contestID, user.ID, true); err != nil {
				log.Printf("[WARN] [DB] 終了後提出の自動参加登録に失敗: %v\n", err)
			}
		}
	}

	if _, err := os.Stat(filepath.Join("contests", contestID, "problems", problemID)); os.IsNotExist(err) {
		_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("エラー: コンテスト `%s` 内に問題 `%s` が見つかりません。", contestID, problemID))
		return
	}

	ext := filepath.Ext(attachment.Filename)
	if _, ok := b.cfg.Languages[ext]; !ok {
		exts := make([]string, 0, len(b.cfg.Languages))
		for k := range b.cfg.Languages {
			exts = append(exts, k)
		}
		sort.Strings(exts)
		_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("エラー: 許可されていないファイル形式です。対応言語: `%s`", strings.Join(exts, ", ")))
		return
	}

	submitDir := filepath.Join("submissions", fmt.Sprintf("%s_%s", user.Username, user.ID), problemID)
	_ = os.MkdirAll(submitDir, os.ModePerm)
	filePath := filepath.Join(submitDir, attachment.Filename)

	if err := fsutil.DownloadAttachment(attachment.URL, filePath); err != nil {
		_, _ = s.ChannelMessageSend(dmChannelID, "エラー: ファイルの保存に失敗しました。")
		return
	}

	submissionData := model.Submission{
		UserID:      user.ID,
		Username:    user.Username,
		ProblemID:   problemID,
		Filename:    attachment.Filename,
		FilePath:    filePath,
		DMChannelID: dmChannelID,
		SubmittedAt: now,
		IsTest:      false,
		IsUpsolve:   isUpsolve,
		ContestID:   contestID,
	}

	if isUpsolve {
		_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("📚 **%s** への終了後提出（Upsolve）を受け付けました！\n問題: `%s`\nファイル: `%s`\n現在ジャッジ中です...（※本番順位・レーティングには影響しません）", contestID, problemID, attachment.Filename))
	} else {
		_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("✅ **%s** への提出を受け付けました！\n問題: `%s`\nファイル: `%s`\n現在ジャッジ中です...", contestID, problemID, attachment.Filename))
	}

	b.judgeEngine.Enqueue(submissionData)
}

func (b *Bot) handleTestProblem(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	dmChannel, err := s.UserChannelCreate(user.ID)
	if err != nil {
		log.Println("DMチャンネル作成エラー:", err)
		respondEphemeral(s, i, "❌ エラー: DMチャンネルの作成に失敗しました。")
		return
	}
	dmChannelID := dmChannel.ID

	respondEphemeral(s, i, "テスト処理を開始しました。結果はDMに送信されます。")

	if !b.isAdmin(user.ID) {
		_, _ = s.ChannelMessageSend(dmChannelID, "⛔ 権限がありません。このコマンドは Admin 専用です。")
		return
	}

	var problemID string
	var attachment *discordgo.MessageAttachment
	for _, opt := range data.Options {
		switch opt.Name {
		case "problem":
			problemID = opt.StringValue()
		case "file":
			attachment = data.Resolved.Attachments[opt.Value.(string)]
		}
	}

	if !b.store.IsProblemExists(problemID) {
		_, _ = s.ChannelMessageSend(dmChannelID, "エラー: 問題が存在しません。")
		return
	}

	testDir := filepath.Join("submissions", "admin_test", problemID)
	_ = os.MkdirAll(testDir, os.ModePerm)
	filePath := filepath.Join(testDir, attachment.Filename)
	if err := fsutil.DownloadAttachment(attachment.URL, filePath); err != nil {
		_, _ = s.ChannelMessageSend(dmChannelID, "エラー: 添付ファイルの保存に失敗しました。")
		return
	}

	submissionData := model.Submission{
		UserID:      user.ID,
		Username:    user.Username,
		ProblemID:   problemID,
		Filename:    attachment.Filename,
		FilePath:    filePath,
		DMChannelID: dmChannelID,
		SubmittedAt: time.Now(),
		IsTest:      true,
	}

	_, _ = s.ChannelMessageSend(dmChannelID, fmt.Sprintf("🔧 **[ADMIN TEST]**\n問題: `%s` に対してテストを実行中...", problemID))
	b.judgeEngine.Enqueue(submissionData)
}
