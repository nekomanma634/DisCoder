package main

import (
	"fmt"
	"io"
	"log"
	"os"
	"os/signal"
	"syscall"

	"github.com/bwmarrin/discordgo"
	"github.com/joho/godotenv"

	"discoder/internal/config"
	"discoder/internal/discord"
	"discoder/internal/exporter"
	"discoder/internal/judge"
	"discoder/internal/rating"
	"discoder/internal/store"
	"discoder/internal/syncer"
)

func setupLogger() (*os.File, error) {
	logFile, err := os.OpenFile("discoder.log", os.O_CREATE|os.O_WRONLY|os.O_APPEND, 0666)
	if err != nil {
		return nil, err
	}
	log.SetOutput(io.MultiWriter(os.Stdout, logFile))
	log.SetFlags(log.Ldate | log.Ltime | log.Lmicroseconds)
	return logFile, nil
}

func main() {
	logFile, err := setupLogger()
	if err != nil {
		log.Fatal("ログファイルの作成に失敗しました:", err)
	}
	defer logFile.Close()

	log.Println("=== Discoder System Starting ===")

	if err := godotenv.Load(); err != nil {
		log.Println("Warning: .envファイルが見つかりません。")
	}

	cfg, err := config.LoadFromEnv()
	if err != nil {
		log.Fatalf("エラー: %v", err)
	}

	st, err := store.Open(cfg.DBPath)
	if err != nil {
		log.Fatalf("データベースの初期化に失敗しました: %v", err)
	}
	defer st.Close()

	dg, err := discordgo.New("Bot " + cfg.DiscordToken)
	if err != nil {
		log.Fatal("Discordセッションの作成に失敗しました:", err)
	}

	judgeEngine := judge.NewEngine(cfg, st)
	judgeEngine.Start(dg)
	defer judgeEngine.Stop()

	ratingSvc := rating.NewService(st, cfg)
	exp := exporter.New(st, cfg)
	bot := discord.NewBot(cfg, st, judgeEngine, ratingSvc, exp)

	bot.RegisterHandlers(dg)
	dg.Identify.Intents = discordgo.IntentsGuildMessages |
		discordgo.IntentsMessageContent |
		discordgo.IntentsDirectMessages |
		discordgo.IntentsGuildMembers

	if err := dg.Open(); err != nil {
		log.Fatal("Discordへの接続に失敗しました:", err)
	}
	defer dg.Close()

	bot.RegisterCommands(dg)

	sched := syncer.NewScheduler(dg)
	sched.RegisterDefaultJobs(cfg, exp, ratingSvc)
	defer sched.Stop()

	gitSync := syncer.NewGitSyncer(cfg.GitSync)
	gitSync.Start()
	defer gitSync.Stop()

	if err := exp.ExportSupportedLanguages(); err != nil {
		log.Printf("[ERROR] [EXPORT] 対応言語設定の出力に失敗しました: %v\n", err)
	}

	fmt.Println("Botが起動しました！終了するには CTRL-C を押してください。")

	sc := make(chan os.Signal, 1)
	signal.Notify(sc, syscall.SIGINT, syscall.SIGTERM, os.Interrupt)
	<-sc
}
