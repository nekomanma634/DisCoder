package exporter

import (
	"log"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/fsutil"
	"discoder/internal/model"
	"discoder/internal/rating"
)

var announcementHeaderRegex = regexp.MustCompile(`^(?:\[([^\[\]]+)\]|【([^【】]+)】)\s*(.*)$`)

// ParseAnnouncementMessage は Discord メッセージ本文を [ラベル] / タイトル / 本文 へ分解する。
func ParseAnnouncementMessage(content string) (tag, title, body string) {
	normalized := strings.ReplaceAll(content, "\r\n", "\n")
	lines := strings.Split(strings.TrimSpace(normalized), "\n")
	if len(lines) == 0 {
		return "告知", "", ""
	}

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

	if strings.HasPrefix(title, "**") && strings.HasSuffix(title, "**") && len(title) > 4 {
		title = strings.TrimSpace(title[2 : len(title)-2])
	}

	body = strings.TrimSpace(strings.Join(restLines, "\n"))
	return tag, title, body
}

// SyncAnnouncementsFromDiscord はアナウンスチャンネルの最新メッセージを frontend/public/announcements.json へ出力する。
func (e *Exporter) SyncAnnouncementsFromDiscord(s *discordgo.Session) error {
	if s == nil || e.cfg.AnnouncementChannelID == "" {
		return nil
	}

	e.announcementMu.Lock()
	defer e.announcementMu.Unlock()

	channelID := e.cfg.AnnouncementChannelID
	guildID := ""
	if ch, err := s.Channel(channelID); err == nil && ch != nil {
		guildID = ch.GuildID
	}

	messages, err := s.ChannelMessages(channelID, 50, "", "", "")
	if err != nil {
		return err
	}

	items := make([]model.WebAnnouncement, 0, len(messages))
	for _, m := range messages {
		if m == nil {
			continue
		}
		if m.Type != discordgo.MessageTypeDefault && m.Type != discordgo.MessageTypeReply {
			continue
		}

		content := strings.TrimSpace(m.Content)
		if content == "" {
			continue
		}

		tag, title, body := ParseAnnouncementMessage(content)
		if title == "" {
			continue
		}

		authorName := ""
		authorAvatar := ""
		if m.Author != nil {
			authorName = rating.DiscordDisplayName(m.Author)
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

		items = append(items, model.WebAnnouncement{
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

	if err := os.MkdirAll(e.cfg.FrontendPublicDir, os.ModePerm); err != nil {
		return err
	}

	payload := model.WebAnnouncementsPayload{
		UpdatedAt:     time.Now().Local().Format(time.RFC3339),
		ChannelID:     channelID,
		Announcements: items,
	}

	outPath := filepath.Join(e.cfg.FrontendPublicDir, "announcements.json")
	if err := fsutil.WriteJSONAtomic(outPath, payload); err != nil {
		return err
	}

	log.Printf("[INFO] [ANNOUNCEMENT] アナウンス %d 件をフロントエンドへ同期しました。\n", len(items))
	return nil
}
