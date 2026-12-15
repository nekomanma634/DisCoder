package discord

import (
	"log"
	"strings"

	"github.com/bwmarrin/discordgo"
)

type roleSpec struct {
	Name  string
	Color int
}

var definedRoles = []roleSpec{
	{Name: "Admin", Color: 0xE74C3C},
	{Name: "Staff", Color: 0xF1C40F},
	{Name: "User", Color: 0x3498DB},
	{Name: "未設定", Color: 0x95A5A6},
}

func ensureGuildRoles(s *discordgo.Session, guildID string) {
	roles, err := s.GuildRoles(guildID)
	if err != nil {
		log.Println("ロール一覧の取得に失敗:", err)
		return
	}

	existing := make(map[string]bool, len(roles))
	for _, r := range roles {
		existing[strings.ToLower(r.Name)] = true
	}

	for _, dr := range definedRoles {
		if !existing[strings.ToLower(dr.Name)] {
			color := dr.Color
			hoist := true
			if _, err := s.GuildRoleCreate(guildID, &discordgo.RoleParams{
				Name:  dr.Name,
				Color: &color,
				Hoist: &hoist,
			}); err != nil {
				log.Printf("❌ ロール '%s' の自動作成に失敗: %v\n", dr.Name, err)
			} else {
				log.Printf("✅ ロール '%s' を自動作成しました。\n", dr.Name)
			}
		}
	}
}

// SyncDiscordRole は DB 権限に合わせて Discord サーバーのロールを同期する。
func SyncDiscordRole(s *discordgo.Session, guildID, userID, roleName string) {
	if guildID == "" {
		return
	}

	ensureGuildRoles(s, guildID)

	roles, err := s.GuildRoles(guildID)
	if err != nil {
		return
	}

	targetRoleName := "User"
	switch roleName {
	case "admin":
		targetRoleName = "Admin"
	case "staff":
		targetRoleName = "Staff"
	case "未設定":
		targetRoleName = "未設定"
	}

	for _, r := range roles {
		for _, dr := range definedRoles {
			if strings.EqualFold(r.Name, dr.Name) {
				_ = s.GuildMemberRoleRemove(guildID, userID, r.ID)
			}
		}
	}

	for _, r := range roles {
		if strings.EqualFold(r.Name, targetRoleName) {
			if err := s.GuildMemberRoleAdd(guildID, userID, r.ID); err != nil {
				log.Printf("ユーザーにロール %s の付与を試みましたが失敗しました (Botの権限不足の可能性があります): %v\n", targetRoleName, err)
			}
			return
		}
	}
}
