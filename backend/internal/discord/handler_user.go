package discord

import (
	"fmt"
	"log"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/rating"
)

func (b *Bot) handleRegister(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User) {
	_, isRegistered, err := b.store.GetUserRole(user.ID)
	if err != nil {
		respondEphemeral(s, i, "データベースエラーが発生しました。")
		return
	}
	if isRegistered {
		respondEphemeral(s, i, "既に登録されています！ `/profile` コマンドで情報を確認してください。")
		return
	}

	username := user.Username
	role := "user"
	if b.cfg.OwnerID != "" && user.ID == b.cfg.OwnerID {
		role = "admin"
	}

	if err := b.store.RegisterUser(user.ID, username, role); err != nil {
		log.Println("ユーザー登録エラー:", err)
		respondEphemeral(s, i, "登録中にエラーが発生しました。")
		return
	}
	_ = b.store.UpdateUserDiscordProfile(user.ID, username, rating.DiscordDisplayName(user), user.AvatarURL("256"))

	go SyncDiscordRole(s, i.GuildID, user.ID, role)

	msg := fmt.Sprintf("✅ 登録が完了しました！\nシステム内のユーザー名: `%s`\n付与されたロール: `%s`", username, role)
	respondEphemeral(s, i, msg)
}

func (b *Bot) handleSetRole(s *discordgo.Session, i *discordgo.InteractionCreate, executor *discordgo.User, data discordgo.ApplicationCommandInteractionData) {
	if !b.isAdmin(executor.ID) {
		respondEphemeral(s, i, "⛔ 権限がありません。このコマンドはAdmin専用です。")
		return
	}

	targetUser := data.Options[0].UserValue(s)
	newRole := data.Options[1].StringValue()

	_, isTargetReg, err := b.store.GetUserRole(targetUser.ID)
	if err != nil || !isTargetReg {
		respondEphemeral(s, i, "対象のユーザーはまだDiscoderシステムに `/register` していません。")
		return
	}

	if err := b.store.UpdateUserRole(targetUser.ID, newRole); err != nil {
		respondEphemeral(s, i, "データベースの更新に失敗しました。")
		return
	}

	go SyncDiscordRole(s, i.GuildID, targetUser.ID, newRole)

	respondEphemeral(s, i, fmt.Sprintf("✅ %s さんの権限を `%s` に変更しました。", targetUser.Username, newRole))
}

func (b *Bot) handleProfile(s *discordgo.Session, i *discordgo.InteractionCreate, user *discordgo.User) {
	role, isRegistered, err := b.store.GetUserRole(user.ID)
	if err != nil {
		respondEphemeral(s, i, "データベースエラーが発生しました。")
		return
	}
	if !isRegistered {
		respondEphemeral(s, i, "未登録です。先に `/register` を実行してください。")
		return
	}
	msg := fmt.Sprintf("👤 **あなたのプロフィール**\nDiscord ID: `%s`\nロール: `%s`", user.ID, role)
	respondEphemeral(s, i, msg)
}
