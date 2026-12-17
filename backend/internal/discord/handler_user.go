package discord

import (
	"errors"
	"fmt"
	"log"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/store"
)

func (b *Bot) handleRegister(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	_, isRegistered, err := b.store.GetUserRole(user.ID)
	if err != nil {
		respondEphemeral(s, i, "データベースエラーが発生しました。")
		return
	}
	if isRegistered {
		respondEphemeral(s, i, "既に登録されています！ハンドル変更は `/change_handle`、確認は `/profile` を使用してください。")
		return
	}

	var rawHandle string
	for _, opt := range data.Options {
		if opt.Name == "handle" {
			rawHandle = opt.StringValue()
		}
	}

	role := "user"
	if b.cfg.OwnerID != "" && user.ID == b.cfg.OwnerID {
		role = "admin"
	}

	publicID, err := b.store.RegisterUser(user.ID, rawHandle, role)
	if err != nil {
		if errors.Is(err, store.ErrInvalidHandle) || errors.Is(err, store.ErrHandleTaken) {
			respondEphemeral(s, i, "❌ "+err.Error())
			return
		}
		log.Println("ユーザー登録エラー:", err)
		respondEphemeral(s, i, "登録中にエラーが発生しました。")
		return
	}

	go SyncDiscordRole(s, i.GuildID, user.ID, role)
	go func(u *discordgo.User) {
		if err := b.ratingSvc.SyncSingleUserAvatar(u); err != nil {
			log.Printf("[WARN] [AVATAR] 登録時アバター同期失敗: %v\n", err)
		}
		_ = b.exporter.ExportUsers()
	}(user)

	msg := fmt.Sprintf(
		"✅ **登録が完了しました！**\n- ハンドルネーム（Web公開名）: `%s`\n- 公開プロフィールID: `%s`\n- ロール: `%s`\n\n※ Discord のユーザー名・ID・CDN URL は Web サイトには公開されません。\n※ ハンドル変更は `/change_handle`、アイコンの非表示は `/toggle_avatar visible:False` からいつでも変更できます。",
		rawHandle, publicID, role,
	)
	respondEphemeral(s, i, msg)
}

func (b *Bot) handleChangeHandle(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	_, isRegistered, err := b.store.GetUserRole(user.ID)
	if err != nil {
		respondEphemeral(s, i, "データベースエラーが発生しました。")
		return
	}
	if !isRegistered {
		respondEphemeral(s, i, "未登録です。先に `/register` を実行してください。")
		return
	}

	var rawHandle string
	for _, opt := range data.Options {
		if opt.Name == "handle" {
			rawHandle = opt.StringValue()
		}
	}

	cleanHandle, err := b.store.UpdateUserHandle(user.ID, rawHandle)
	if err != nil {
		if errors.Is(err, store.ErrInvalidHandle) || errors.Is(err, store.ErrHandleTaken) {
			respondEphemeral(s, i, "❌ "+err.Error())
			return
		}
		log.Println("ハンドル変更エラー:", err)
		respondEphemeral(s, i, "データベースの更新に失敗しました。")
		return
	}

	go func() {
		_ = b.exporter.ExportUsers()
		_ = b.exporter.ExportAllPublishedRankings()
	}()

	respondEphemeral(s, i, fmt.Sprintf("✅ ハンドルネームを `%s` に変更しました。Web サイトのデータも順次更新されます。", cleanHandle))
}

func (b *Bot) handleToggleAvatar(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	_, isRegistered, err := b.store.GetUserRole(user.ID)
	if err != nil {
		respondEphemeral(s, i, "データベースエラーが発生しました。")
		return
	}
	if !isRegistered {
		respondEphemeral(s, i, "未登録です。先に `/register` を実行してください。")
		return
	}

	visible := true
	for _, opt := range data.Options {
		if opt.Name == "visible" {
			visible = opt.BoolValue()
		}
	}

	if err := b.store.SetUserHideAvatar(user.ID, !visible); err != nil {
		respondEphemeral(s, i, "設定の更新に失敗しました。")
		return
	}

	go func(u *discordgo.User) {
		if err := b.ratingSvc.SyncSingleUserAvatar(u); err != nil {
			log.Printf("[WARN] [AVATAR] アイコン切替時の同期失敗: %v\n", err)
		}
		_ = b.exporter.ExportUsers()
	}(user)

	if visible {
		respondEphemeral(s, i, "✅ Web サイトでのアイコン表示を **公開** に切り替えました（画像はサーバー経由で保存・配信されます）。")
	} else {
		respondEphemeral(s, i, "✅ Web サイトでのアイコン表示を **非表示** に切り替え、保存済みの画像ファイルを削除しました。")
	}
}

func (b *Bot) handleSetRole(s *discordgo.Session, i *discordgo.InteractionCreate, executor *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	if !b.isAdmin(executor.ID) {
		respondEphemeral(s, i, "⛔ 権限がありません。このコマンドはAdmin専用です。")
		return
	}

	targetUser := data.Options[0].UserValue(s)
	newRole := data.Options[1].StringValue()

	targetRecord, err := b.store.GetUserByDiscordID(targetUser.ID)
	if err != nil || targetRecord == nil {
		respondEphemeral(s, i, "対象のユーザーはまだDiscoderシステムに `/register` していません。")
		return
	}

	if err := b.store.UpdateUserRole(targetUser.ID, newRole); err != nil {
		respondEphemeral(s, i, "データベースの更新に失敗しました。")
		return
	}

	go SyncDiscordRole(s, i.GuildID, targetUser.ID, newRole)
	go func() { _ = b.exporter.ExportUsers() }()

	respondEphemeral(s, i, fmt.Sprintf("✅ `%s` さんの権限を `%s` に変更しました。", targetRecord.Handle, newRole))
}

func (b *Bot) handleProfile(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User) {
	u, err := b.store.GetUserByDiscordID(user.ID)
	if err != nil {
		respondEphemeral(s, i, "データベースエラーが発生しました。")
		return
	}
	if u == nil {
		respondEphemeral(s, i, "未登録です。先に `/register handle:<希望名>` を実行してください。")
		return
	}

	avatarStatus := "公開（ローカルミラー）"
	if u.HideAvatar {
		avatarStatus = "非表示"
	}

	msg := fmt.Sprintf(
		"👤 **あなたのプロフィール**\n- ハンドルネーム: `%s`\n- 公開プロフィールID: `%s`\n- ロール: `%s`\n- レート: `%d`（最高: `%d` / 参加: `%d`回）\n- Web アイコン表示: %s",
		u.Handle, u.PublicID, u.Role, u.Rating, u.MaxRating, u.RatedMatches, avatarStatus,
	)
	respondEphemeral(s, i, msg)
}
