package main

import (
	"log"

	"github.com/bwmarrin/discordgo"
)

func registerCommands(dg *discordgo.Session) {
	commands := []*discordgo.ApplicationCommand{
		// --- 一般参加者向け ---
		{
			Name:        "register",
			Description: "Discoderシステムにユーザー登録します",
		},
		{
			Name:        "profile",
			Description: "自分の登録情報と現在の権限（ロール）を確認します",
		},
		{
			Name:        "join_contest",
			Description: "指定したコンテストに参加登録（エントリー）します",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "contest",
					Description: "参加するコンテストID (例: dbc001)",
					Required:    true,
				},
			},
		},
		{
			Name:        "submit",
			Description: "コンテストの問題にソースコードを提出します（終了後はUpsolve提出可）",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "contest",
					Description: "提出先のコンテストID (例: dbc001)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "problem",
					Description: "提出先の問題ID (例: dbc001_a)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "file",
					Description: "提出するソースコード",
					Required:    true,
				},
			},
		},
		{
			Name:        "contest_ranking",
			Description: "コンテストの順位表を表示します",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "contest",
					Description: "順位表を見るコンテストID (例: dbc001)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "mode",
					Description: "表示する順位表の種類（省略時は本番順位表）",
					Required:    false,
					Choices: []*discordgo.ApplicationCommandOptionChoice{
						{Name: "コンテスト時間内（本番）", Value: "official"},
						{Name: "終了後込み（Upsolve含む）", Value: "overall"},
					},
				},
			},
		},

		// --- 運営 (Staff / Admin) 向け ---
		{
			Name:        "create_problem",
			Description: "【Admin/Staff専用】新しい問題（アルゴリズム）を作成・登録します",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "name",
					Description: "問題ID (半角英数字・アンダースコア。例: dbc001_a)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "title",
					Description: "問題の表示名 (例: はじめての足し算)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "statement",
					Description: "問題文ファイル (.md)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "testcases",
					Description: "テストケース (.zip形式。中に in/ と out/ フォルダを含める)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "config",
					Description: "問題の設定ファイル (.json形式 / 時間・メモリ制限・配点)",
					Required:    false,
				},
			},
		},
		{
			Name:        "create_heuristic_problem",
			Description: "【Admin/Staff専用】ヒューリスティック問題（Scorer付き）を作成・登録します",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "name",
					Description: "問題ID (半角英数字・アンダースコア。例: dhc001_a)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "title",
					Description: "問題の表示名 (例: 経路最適化)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "statement",
					Description: "問題文ファイル (.md)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "testcases",
					Description: "入力テストケース (.zip形式。中に .in または .txt を含める)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "scorer",
					Description: "スコア計算プログラム (.py / .cpp / .go / .rs 等。引数: <in> <out>)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "score_mode",
					Description: "スコアの集計方式",
					Required:    true,
					Choices: []*discordgo.ApplicationCommandOptionChoice{
						{Name: "絶対スコア（大きいほど高得点・合算）", Value: "absolute_max"},
						{Name: "相対スコア（AHC方式・大きいほど高得点）", Value: "relative_max"},
						{Name: "相対スコア（AHC方式・小さいほど高得点）", Value: "relative_min"},
					},
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "config",
					Description: "追加設定 (.json形式 / time_limit, memory_limit, relative_scale, partial_scoring)",
					Required:    false,
				},
			},
		},
		{
			Name:        "list_problems",
			Description: "【Admin/Staff専用】登録されている問題の一覧を表示します",
		},
		{
			Name:        "add_problem",
			Description: "【Admin/Staff専用】既存の問題を指定したコンテストに追加します",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "problem",
					Description: "追加する問題のID (例: dbc001_a)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "contest",
					Description: "追加先のコンテストID (例: dbc001)",
					Required:    true,
				},
			},
		},
		{
			Name:        "import_md",
			Description: "【Admin/Staff専用】メタデータ付きMarkdownからコンテストや問題を自動構築します",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "file",
					Description: "メタデータを含むMarkdownファイル (.md)",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "type",
					Description: "コンテスト種別フラグ（省略時はMD内メタデータ、未記載なら algorithm）",
					Required:    false,
					Choices: []*discordgo.ApplicationCommandOptionChoice{
						{Name: "アルゴリズム (通常)", Value: "algorithm"},
						{Name: "ヒューリスティック (AHC形式)", Value: "heuristic"},
					},
				},
			},
		},
		{
			Name:        "publish_contest",
			Description: "【Admin/Staff専用】指定したコンテストの問題・順位表をWebサイトに公開・更新します",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "contest",
					Description: "公開・更新するコンテストID (例: dbc001)",
					Required:    true,
				},
			},
		},
		{
			Name:        "recalc_ratings",
			Description: "【Admin/Staff専用】全終了コンテストのレートを最初から再計算し、ユーザー情報をWeb同期します",
		},

		// --- 管理者 (Admin) 専用 ---
		{
			Name:        "test_problem",
			Description: "【Admin専用】問題のテストケースに対してコードを検証実行します（順位・レートに無影響）",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "problem",
					Description: "検証する問題ID",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionAttachment,
					Name:        "file",
					Description: "想定解などのソースコード",
					Required:    true,
				},
			},
		},
		{
			Name:        "set_role",
			Description: "【Admin専用】ユーザーの権限 (admin / staff / user) を変更します",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionUser,
					Name:        "target",
					Description: "権限を変更するユーザー",
					Required:    true,
				},
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "role",
					Description: "付与する権限 (admin / staff / user)",
					Required:    true,
					Choices: []*discordgo.ApplicationCommandOptionChoice{
						{Name: "Admin (管理者)", Value: "admin"},
						{Name: "Staff (運営)", Value: "staff"},
						{Name: "User (一般参加者)", Value: "user"},
					},
				},
			},
		},
		{
			Name:        "sandbox",
			Description: "【Admin専用】ジャッジ用サンドボックスコンテナの管理を行います",
			Options: []*discordgo.ApplicationCommandOption{
				{
					Type:        discordgo.ApplicationCommandOptionString,
					Name:        "action",
					Description: "実行する操作",
					Required:    true,
					Choices: []*discordgo.ApplicationCommandOptionChoice{
						{Name: "状態確認 (status)", Value: "status"},
						{Name: "起動・構築 (start)", Value: "start"},
						{Name: "停止 (stop)", Value: "stop"},
						{Name: "完全削除 (delete)", Value: "delete"},
					},
				},
			},
		},
	}

	if _, err := dg.ApplicationCommandBulkOverwrite(dg.State.User.ID, "", commands); err != nil {
		log.Panicf("スラッシュコマンドの一括登録に失敗しました: %v", err)
	}
	log.Printf("スラッシュコマンド %d 件の同期が完了しました。\n", len(commands))
}

func interactionCreate(s *discordgo.Session, i *discordgo.InteractionCreate) {
	if i.Type != discordgo.InteractionApplicationCommand {
		return
	}

	data := i.ApplicationCommandData()
	user := i.User
	if i.Member != nil {
		user = i.Member.User
	}

	dmChannel, err := s.UserChannelCreate(user.ID)
	if err != nil {
		log.Println("DMチャンネル作成エラー:", err)
		return
	}

	go func(u *discordgo.User) {
		if _, isReg, err := getUserRole(u.ID); err == nil && isReg {
			_ = updateUserDiscordProfile(u.ID, u.Username, getDiscordDisplayName(u), u.AvatarURL("256"))
		}
	}(user)

	switch data.Name {
	case "register":
		handleRegister(s, i, user, data)
	case "profile":
		handleProfile(s, i, user)
	case "join_contest":
		handleJoinContest(s, i, user, data)
	case "submit":
		handleSubmit(s, i, user, dmChannel.ID, data)
	case "contest_ranking":
		handleContestRanking(s, i, user, data)
	case "create_problem":
		handleCreateProblem(s, i, user, data)
	case "create_heuristic_problem":
		handleCreateHeuristicProblem(s, i, user, data)
	case "list_problems":
		handleProblems(s, i, user)
	case "add_problem":
		handleCopyProblem(s, i, user, data)
	case "import_md":
		handleUploadDoc(s, i, user, data)
	case "publish_contest":
		handleExportWeb(s, i, user, data)
	case "recalc_ratings":
		handleRecalcRatings(s, i, user)
	case "test_problem":
		handleTestProblem(s, i, user, dmChannel.ID, data)
	case "set_role":
		handleSetRole(s, i, user, data)
	case "sandbox":
		handleSandbox(s, i, user, data)
	}
}
