package discord

import (
	"log"
	"strings"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/config"
	"discoder/internal/exporter"
	"discoder/internal/judge"
	"discoder/internal/rating"
	"discoder/internal/store"
)

// Bot は Discord のスラッシュコマンドとイベントハンドラを統括する。
type Bot struct {
	cfg         *config.Config
	store       *store.Store
	judgeEngine *judge.Engine
	ratingSvc   *rating.Service
	exporter    *exporter.Exporter
}

func NewBot(
	cfg *config.Config,
	st *store.Store,
	judgeEngine *judge.Engine,
	ratingSvc *rating.Service,
	exp *exporter.Exporter,
) *Bot {
	return &Bot{
		cfg:         cfg,
		store:       st,
		judgeEngine: judgeEngine,
		ratingSvc:   ratingSvc,
		exporter:    exp,
	}
}

// RegisterHandlers は Discord セッションへ全イベントハンドラを登録する。
func (b *Bot) RegisterHandlers(dg *discordgo.Session) {
	dg.AddHandler(b.handleInteractionCreate)

	dg.AddHandler(func(s *discordgo.Session, m *discordgo.GuildMemberAdd) {
		log.Printf("[JOIN] %s さんがサーバーに参加しました。未設定ロールを付与します。\n", m.User.Username)
		SyncDiscordRole(s, m.GuildID, m.User.ID, "未設定")
	})

	dg.AddHandler(b.handleAnnouncementCreate)
	dg.AddHandler(b.handleAnnouncementUpdate)
	dg.AddHandler(b.handleAnnouncementDelete)
}

// RegisterCommands は全スラッシュコマンドを Discord API へ一括同期する。
func (b *Bot) RegisterCommands(dg *discordgo.Session) {
	cmds := commandDefinitions()
	if _, err := dg.ApplicationCommandBulkOverwrite(dg.State.User.ID, "", cmds); err != nil {
		log.Panicf("スラッシュコマンドの一括登録に失敗しました: %v", err)
	}
	log.Printf("スラッシュコマンド %d 件の同期が完了しました。\n", len(cmds))
}

func (b *Bot) handleInteractionCreate(s *discordgo.Session, i *discordgo.InteractionCreate) {
	if i.Type != discordgo.InteractionApplicationCommand {
		return
	}

	data := i.ApplicationCommandData()
	user := i.User
	if i.Member != nil {
		user = i.Member.User
	}

	go func(u *discordgo.User) {
		if err := b.ratingSvc.SyncSingleUserAvatar(u); err != nil {
			log.Printf("[WARN] [AVATAR] アバター同期失敗: %v\n", err)
		}
	}(user)

	switch data.Name {
	case "register":
		b.handleRegister(s, i, user, data)
	case "change_handle":
		b.handleChangeHandle(s, i, user, data)
	case "toggle_avatar":
		b.handleToggleAvatar(s, i, user, data)
	case "profile":
		b.handleProfile(s, i, user)
	case "join_contest":
		b.handleJoinContest(s, i, user, data)
	case "submit":
		b.handleSubmit(s, i, user, data)
	case "contest_ranking":
		b.handleContestRanking(s, i, data)
	case "create_problem":
		b.handleCreateProblem(s, i, user, data)
	case "create_heuristic_problem":
		b.handleCreateHeuristicProblem(s, i, user, data)
	case "list_problems":
		b.handleListProblems(s, i, user)
	case "add_problem":
		b.handleAddProblem(s, i, user, data)
	case "import_md":
		b.handleImportMD(s, i, user, data)
	case "publish_contest":
		b.handlePublishContest(s, i, user, data)
	case "recalc_ratings":
		b.handleRecalcRatings(s, i, user)
	case "test_problem":
		b.handleTestProblem(s, i, user, data)
	case "set_role":
		b.handleSetRole(s, i, user, data)
	case "sandbox":
		b.handleSandbox(s, i, user, data)
	case "delete_contest":
		b.handleDeleteContest(s, i, user, data)
	case "delete_problem":
		b.handleDeleteProblem(s, i, user, data)
	}
}

func (b *Bot) handleAnnouncementCreate(s *discordgo.Session, m *discordgo.MessageCreate) {
	if m == nil || b.cfg.AnnouncementChannelID == "" || m.ChannelID != b.cfg.AnnouncementChannelID {
		return
	}
	b.syncAnnouncementsAsync(s, "投稿")
}

func (b *Bot) handleAnnouncementUpdate(s *discordgo.Session, m *discordgo.MessageUpdate) {
	if m == nil || b.cfg.AnnouncementChannelID == "" || m.ChannelID != b.cfg.AnnouncementChannelID {
		return
	}
	b.syncAnnouncementsAsync(s, "編集")
}

func (b *Bot) handleAnnouncementDelete(s *discordgo.Session, m *discordgo.MessageDelete) {
	if m == nil || b.cfg.AnnouncementChannelID == "" || m.ChannelID != b.cfg.AnnouncementChannelID {
		return
	}
	b.syncAnnouncementsAsync(s, "削除")
}

func (b *Bot) syncAnnouncementsAsync(s *discordgo.Session, eventLabel string) {
	go func() {
		if err := b.exporter.SyncAnnouncementsFromDiscord(s); err != nil {
			log.Printf("[ERROR] [ANNOUNCEMENT] %sイベントの同期失敗: %v\n", eventLabel, err)
		}
	}()
}

// --- 権限・応答ヘルパー ---

func (b *Bot) isAdmin(userID string) bool {
	role, isReg, err := b.store.GetUserRole(userID)
	return err == nil && isReg && role == "admin"
}

func (b *Bot) isStaffOrAdmin(userID string) bool {
	role, isReg, err := b.store.GetUserRole(userID)
	return err == nil && isReg && (role == "admin" || role == "staff")
}

func respondEphemeral(s *discordgo.Session, i *discordgo.InteractionCreate, content string) {
	_ = s.InteractionRespond(i.Interaction, &discordgo.InteractionResponse{
		Type: discordgo.InteractionResponseChannelMessageWithSource,
		Data: &discordgo.InteractionResponseData{
			Content: content,
			Flags:   discordgo.MessageFlagsEphemeral,
		},
	})
}

func editEphemeral(s *discordgo.Session, i *discordgo.InteractionCreate, newContent string) {
	_, _ = s.InteractionResponseEdit(i.Interaction, &discordgo.WebhookEdit{
		Content: &newContent,
	})
}

func isSafeEntityID(id string) bool {
	if id == "" || id == "." || id == ".." {
		return false
	}
	return !strings.ContainsAny(id, `/\`) && !strings.Contains(id, "..")
}
