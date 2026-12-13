package main

import (
	"log"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"sync"
	"time"

	"github.com/bwmarrin/discordgo"
)

type WebAnnouncement struct {
	ID           string   `json:"id"`
	Tag          string   `json:"tag"`
	Title        string   `json:"title"`
	Body         string   `json:"body"`
	AuthorName   string   `json:"author_name"`
	AuthorAvatar string   `json:"author_avatar"`
	PublishedAt  string   `json:"published_at"`
	EditedAt     *string  `json:"edited_at,omitempty"`
	DiscordURL   string   `json:"discord_url,omitempty"`
	Images       []string `json:"images,omitempty"`
}

type WebAnnouncementsPayload struct {
	UpdatedAt     string            `json:"updated_at"`
	ChannelID     string            `json:"channel_id"`
	Announcements []WebAnnouncement `json:"announcements"`
}

var (
	announcementSyncMu      sync.Mutex
	announcementHeaderRegex = regexp.MustCompile(`^(?:\[([^\[\]]+)\]|【([^【】]+)】)\s*(.*)$`)
)

func getAnnouncementChannelID() string {
	return strings.TrimSpace(os.Getenv("ANNOUNCEMENT_CHANNEL_ID"))
}

// Discordメッセージ本文を [ラベル] / タイトル / 本文 に分解する
func parseAnnouncementMessage(content string) (tag, title, body string) {
	normalized := strings.ReplaceAll(content, "\r\n", "\n")
	lines := strings.Split(strings.TrimSpace(normalized), "\n")
	if len(lines) == 0 {
		return "告知", "", ""
	}

	// 1行目の先頭にある Markdown 見出し記号 (#) を除去してから判定
	firstLine := strings.TrimSpace(strings.TrimLeft(lines[0], "#"))
	restLines := lines[1:]

	tag = "告知"
	if m := announcementHeaderRegex.FindStringSubmatch(firstLine); m != nil {
		if m[1] != "" {
			tag = strings.TrimSpace(m[1])
		} else if m[2] != "" {
			tag = strings.TrimSpace(m[2])
		}
		title = strings.TrimSpace(m[3])
	} else {
		title = firstLine
	}

	// 1行目にラベルだけ書いて改行した場合、次の非空行をタイトルとして拾う
	if title == "" {
		for idx, l := range restLines {
			trimmed := strings.TrimSpace(strings.TrimLeft(l, "#"))
			if trimmed != "" {
				title = trimmed
				restLines = restLines[idx+1:]
				break
			}
		}
	}

	// タイトル両端の太字装飾 (**タイトル**) は見やすく剥がす
	if strings.HasPrefix(title, "**") && strings.HasSuffix(title, "**") && len(title) > 4 {
		title = strings.TrimSpace(title[2 : len(title)-2])
	}

	body = strings.TrimSpace(strings.Join(restLines, "\n"))
	return tag, title, body
}

// Discordのアナウンスチャンネルから最新メッセージを取得し、frontend/public/announcements.json へ出力する
func syncAnnouncementsFromDiscord(s *discordgo.Session) error {
	if s == nil {
		return nil
	}
	channelID := getAnnouncementChannelID()
	if channelID == "" {
		return nil
	}

	announcementSyncMu.Lock()
	defer announcementSyncMu.Unlock()

	guildID := ""
	if ch, err := s.Channel(channelID); err == nil && ch != nil {
		guildID = ch.GuildID
	}

	messages, err := s.ChannelMessages(channelID, 50, "", "", "")
	if err != nil {
		return err
	}

	items := make([]WebAnnouncement, 0, len(messages))
	for _, m := range messages {
		if m == nil {
			continue
		}
		// ピン留め通知などのシステムメッセージを除外
		if m.Type != discordgo.MessageTypeDefault && m.Type != discordgo.MessageTypeReply {
			continue
		}

		content := strings.TrimSpace(m.Content)
		if content == "" {
			continue
		}

		tag, title, body := parseAnnouncementMessage(content)
		if title == "" {
			continue
		}

		authorName := ""
		authorAvatar := ""
		if m.Author != nil {
			authorName = getDiscordDisplayName(m.Author)
			authorAvatar = m.Author.AvatarURL("64")
		}

		var editedAt *string
		if m.EditedTimestamp != nil {
			formatted := m.EditedTimestamp.Local().Format(time.RFC3339)
			editedAt = &formatted
		}

		discordURL := ""
		if guildID != "" {
			discordURL = "https://discord.com/channels/" + guildID + "/" + channelID + "/" + m.ID
		}

		var images []string
		for _, att := range m.Attachments {
			if strings.HasPrefix(att.ContentType, "image/") {
				images = append(images, att.URL)
			}
		}

		items = append(items, WebAnnouncement{
			ID:           m.ID,
			Tag:          tag,
			Title:        title,
			Body:         body,
			AuthorName:   authorName,
			AuthorAvatar: authorAvatar,
			PublishedAt:  m.Timestamp.Local().Format(time.RFC3339),
			EditedAt:     editedAt,
			DiscordURL:   discordURL,
			Images:       images,
		})
	}

	publicDir := filepath.Join("..", "frontend", "public")
	if err := os.MkdirAll(publicDir, os.ModePerm); err != nil {
		return err
	}

	payload := WebAnnouncementsPayload{
		UpdatedAt:     time.Now().Local().Format(time.RFC3339),
		ChannelID:     channelID,
		Announcements: items,
	}

	outPath := filepath.Join(publicDir, "announcements.json")
	if err := writeJSONAtomic(outPath, payload); err != nil {
		return err
	}

	log.Printf("[INFO] [ANNOUNCEMENT] アナウンス %d 件をフロントエンドへ同期しました。\n", len(items))
	return nil
}

// --- Discord イベントハンドラ（投稿・編集・削除をリアルタイム検知） ---

func handleAnnouncementMessageCreate(s *discordgo.Session, m *discordgo.MessageCreate) {
	if m == nil || m.ChannelID != getAnnouncementChannelID() {
		return
	}
	go func() {
		if err := syncAnnouncementsFromDiscord(s); err != nil {
			log.Printf("[ERROR] [ANNOUNCEMENT] 投稿イベントの同期失敗: %v\n", err)
		}
	}()
}

func handleAnnouncementMessageUpdate(s *discordgo.Session, m *discordgo.MessageUpdate) {
	if m == nil || m.ChannelID != getAnnouncementChannelID() {
		return
	}
	go func() {
		if err := syncAnnouncementsFromDiscord(s); err != nil {
			log.Printf("[ERROR] [ANNOUNCEMENT] 編集イベントの同期失敗: %v\n", err)
		}
	}()
}

func handleAnnouncementMessageDelete(s *discordgo.Session, m *discordgo.MessageDelete) {
	if m == nil || m.ChannelID != getAnnouncementChannelID() {
		return
	}
	go func() {
		if err := syncAnnouncementsFromDiscord(s); err != nil {
			log.Printf("[ERROR] [ANNOUNCEMENT] 削除イベントの同期失敗: %v\n", err)
		}
	}()
}
