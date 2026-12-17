package rating

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
	"sort"

	"github.com/bwmarrin/discordgo"

	"discoder/internal/config"
	"discoder/internal/model"
	"discoder/internal/store"
)

// Service はレーティング計算とアバター画像のローカルミラー同期を担当する。
type Service struct {
	store *store.Store
	cfg   *config.Config
}

func NewService(st *store.Store, cfg *config.Config) *Service {
	return &Service{store: st, cfg: cfg}
}

// SyncSingleUserAvatar は指定ユーザーのアバター画像を Discord から取得してローカルへ洗浄保存する。
func (svc *Service) SyncSingleUserAvatar(du *discordgo.User) error {
	if du == nil {
		return nil
	}
	u, err := svc.store.GetUserByDiscordID(du.ID)
	if err != nil || u == nil {
		return err
	}

	newHash, newFile, err := MirrorUserAvatar(
		svc.cfg.FrontendPublicDir,
		u.PublicID,
		u.DiscordID,
		du.Avatar,
		u.HideAvatar,
		u.AvatarSourceHash,
		u.AvatarFile,
	)
	if err != nil {
		return err
	}
	if newHash == u.AvatarSourceHash && newFile == u.AvatarFile {
		return nil
	}
	return svc.store.UpdateUserAvatar(u.DiscordID, newHash, newFile)
}

// SyncAllUserProfilesFromDiscord は全登録ユーザーのアバター画像をローカルへミラー同期する。
// ユーザーが設定した希望ハンドルネームは変更しない。
func (svc *Service) SyncAllUserProfilesFromDiscord(s *discordgo.Session) error {
	if s == nil {
		return nil
	}
	users, err := svc.store.GetAllUsers()
	if err != nil {
		return err
	}

	updated := 0
	for _, u := range users {
		du, err := s.User(u.DiscordID)
		if err != nil {
			log.Printf("[WARN] [AVATAR] Discordユーザー取得失敗 (public_id=%s): %v\n", u.PublicID, err)
			continue
		}

		newHash, newFile, err := MirrorUserAvatar(
			svc.cfg.FrontendPublicDir,
			u.PublicID,
			u.DiscordID,
			du.Avatar,
			u.HideAvatar,
			u.AvatarSourceHash,
			u.AvatarFile,
		)
		if err != nil {
			log.Printf("[WARN] [AVATAR] アバターミラーリング失敗 (public_id=%s): %v\n", u.PublicID, err)
			continue
		}

		if newHash != u.AvatarSourceHash || newFile != u.AvatarFile {
			if err := svc.store.UpdateUserAvatar(u.DiscordID, newHash, newFile); err != nil {
				log.Printf("[WARN] [AVATAR] DB更新失敗 (public_id=%s): %v\n", u.PublicID, err)
				continue
			}
			updated++
		}
	}

	log.Printf("[INFO] [AVATAR] ローカルアバター同期完了 (更新: %d/%d名)\n", updated, len(users))
	return nil
}

// CalculatePendingRatings は終了済みかつ未計算 (rating_calculated = 0) のコンテストを差分確定する。
func (svc *Service) CalculatePendingRatings() (int, error) {
	pendingContests, err := svc.store.GetUnratedFinishedContests()
	if err != nil {
		return 0, fmt.Errorf("未計算コンテスト取得失敗: %w", err)
	}
	if len(pendingContests) == 0 {
		return 0, nil
	}

	dbUsers, err := svc.store.GetAllUsers()
	if err != nil {
		return 0, err
	}
	states := make(map[string]*model.UserRatingState, len(dbUsers))
	for _, u := range dbUsers {
		inner := u.InnerRating
		if u.RatedMatches == 0 {
			inner = InitialInnerRating
		}
		states[u.DiscordID] = &model.UserRatingState{
			InnerRating:  inner,
			Rating:       u.Rating,
			MaxRating:    u.MaxRating,
			RatedMatches: u.RatedMatches,
		}
	}

	batches := make([]store.PendingContestRatingBatch, 0, len(pendingContests))
	for _, c := range pendingContests {
		histories, touchedUsers, err := svc.evaluateContest(c, states)
		if err != nil {
			return 0, err
		}
		batches = append(batches, store.PendingContestRatingBatch{
			ContestID:    c.ID,
			TouchedUsers: touchedUsers,
			Histories:    histories,
		})
	}

	if err := svc.store.ApplyPendingRatingsTx(batches, states); err != nil {
		return 0, err
	}

	log.Printf("[INFO] [RATING] 新規終了コンテスト %d 件のレーティングを確定しました。\n", len(pendingContests))
	return len(pendingContests), nil
}

// RecalculateAllRatings は全終了済みコンテストを時系列順に頭から再計算する。
func (svc *Service) RecalculateAllRatings() error {
	contests, err := svc.store.GetFinishedContestsChronological()
	if err != nil {
		return fmt.Errorf("終了済みコンテスト取得失敗: %w", err)
	}

	states := make(map[string]*model.UserRatingState)
	allHistory := make([]model.RatingHistoryInsert, 0)
	contestIDs := make([]string, 0, len(contests))

	for _, c := range contests {
		histories, _, err := svc.evaluateContest(c, states)
		if err != nil {
			return err
		}
		allHistory = append(allHistory, histories...)
		contestIDs = append(contestIDs, c.ID)
	}

	if err := svc.store.ReplaceAllRatingsTx(InitialInnerRating, contestIDs, states, allHistory); err != nil {
		return err
	}

	log.Printf("[INFO] [RATING] 全コンテストのレーティング再計算完了 (対象: %d件, 計算ユーザー: %d名)\n", len(contests), len(states))
	return nil
}

func (svc *Service) evaluateContest(
	c model.ContestBasicInfo,
	states map[string]*model.UserRatingState,
) ([]model.RatingHistoryInsert, []string, error) {
	participants, err := svc.store.GetContestRanking(c.ID, false)
	if err != nil {
		return nil, nil, fmt.Errorf("コンテスト %s の本番ランキング取得失敗: %w", c.ID, err)
	}
	if len(participants) == 0 {
		return nil, nil, nil
	}

	acMap, err := svc.store.GetContestACRecords(c.ID, true)
	if err != nil {
		return nil, nil, fmt.Errorf("コンテスト %s の本番AC記録取得失敗: %w", c.ID, err)
	}

	problems := loadContestProblems(c.ID, acMap)
	contestType := svc.store.GetContestType(c.ID)
	histories, touched := ApplyContestToStates(c, contestType, participants, acMap, problems, states)
	return histories, touched, nil
}

func loadContestProblems(contestID string, acMap map[string]map[string]model.ContestACRecord) []ContestProblemInfo {
	probScores := make(map[string]int)

	problemsDir := filepath.Join("contests", contestID, "problems")
	if entries, err := os.ReadDir(problemsDir); err == nil {
		for _, e := range entries {
			if !e.IsDir() {
				continue
			}
			probID := e.Name()
			score := 100
			cfgPath := filepath.Join(problemsDir, probID, "config.json")
			if data, err := os.ReadFile(cfgPath); err == nil {
				var cfg struct {
					Score int `json:"score"`
				}
				if json.Unmarshal(data, &cfg) == nil && cfg.Score > 0 {
					score = cfg.Score
				}
			}
			probScores[probID] = score
		}
	}

	for _, userACs := range acMap {
		for probID, rec := range userACs {
			if _, ok := probScores[probID]; !ok {
				score := rec.Score
				if score <= 0 {
					score = 100
				}
				probScores[probID] = score
			}
		}
	}

	result := make([]ContestProblemInfo, 0, len(probScores))
	for id, score := range probScores {
		result = append(result, ContestProblemInfo{ID: id, Score: score})
	}
	sort.Slice(result, func(i, j int) bool {
		return result[i].ID < result[j].ID
	})
	return result
}
