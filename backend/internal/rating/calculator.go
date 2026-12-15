package rating

import (
	"math"

	"discoder/internal/model"
)

const InitialInnerRating = 600.0

// ColorTier はレーティング帯の色と変動安定係数を表す。
type ColorTier struct {
	Name      string
	Hex       string
	MinRating int
	Stability float64
}

var colorTiers = []ColorTier{
	{Name: "Red", Hex: "#FF0000", MinRating: 2800, Stability: 0.80},
	{Name: "Orange", Hex: "#FF8000", MinRating: 2400, Stability: 0.82},
	{Name: "Yellow", Hex: "#C0C000", MinRating: 2000, Stability: 0.85},
	{Name: "Blue", Hex: "#0000FF", MinRating: 1600, Stability: 0.88},
	{Name: "Cyan", Hex: "#00C0C0", MinRating: 1200, Stability: 0.92},
	{Name: "Green", Hex: "#008000", MinRating: 800, Stability: 0.96},
	{Name: "Brown", Hex: "#804000", MinRating: 400, Stability: 1.00},
	{Name: "Gray", Hex: "#808080", MinRating: 0, Stability: 1.00},
}

// GetColorTier は現在レートと参加回数から色レベルを返す。
func GetColorTier(rating int, ratedMatches int) ColorTier {
	if ratedMatches <= 0 {
		return ColorTier{Name: "Unrated", Hex: "#808080", MinRating: 0, Stability: 1.00}
	}
	for _, tier := range colorTiers {
		if rating >= tier.MinRating {
			return tier
		}
	}
	return colorTiers[len(colorTiers)-1]
}

// ContestProblemInfo はレート計算に用いる問題の配点・推定難易度を保持する。
type ContestProblemInfo struct {
	ID         string
	Score      int
	Difficulty float64
}

// ScoreToPriorDifficulty は配点から事前難易度を推定する。
func ScoreToPriorDifficulty(score int) float64 {
	s := float64(score)
	var d float64
	switch {
	case s <= 100:
		d = 200.0 * (s / 100.0)
	case s <= 300:
		d = 200.0 + (s-100.0)*3.0
	default:
		d = 800.0 + (s-300.0)*4.0
	}
	return ClampFloat(d, 100.0, 3200.0)
}

// EstimateProblemDifficulty は参加者の内部レート分布と AC 数から問題の推定難易度 D_p を算出する。
func EstimateProblemDifficulty(innerRatings []float64, acCount int, score int) float64 {
	n := len(innerRatings)
	priorD := ScoreToPriorDifficulty(score)
	if n == 0 {
		return priorD
	}

	smoothedAC := (float64(acCount) + 0.5) / (float64(n) + 1.0) * float64(n)

	low, high := -2000.0, 6000.0
	for iter := 0; iter < 60; iter++ {
		mid := (low + high) / 2.0
		expectedAC := 0.0
		for _, r := range innerRatings {
			expectedAC += 1.0 / (1.0 + math.Pow(10.0, (mid-r)/400.0))
		}
		if expectedAC > smoothedAC {
			low = mid
		} else {
			high = mid
		}
	}
	empD := (low + high) / 2.0

	wEmp := float64(n) / (float64(n) + 5.0)
	return wEmp*empD + (1.0-wEmp)*priorD
}

// CalcRelativePerformance は参加者の内部レート分布と実順位から相対パフォーマンスを算出する。
func CalcRelativePerformance(innerRatings []float64, effectiveRank float64) float64 {
	low, high := -2000.0, 6000.0
	for iter := 0; iter < 60; iter++ {
		mid := (low + high) / 2.0
		expectedRank := 0.5
		for _, r := range innerRatings {
			expectedRank += 1.0 / (1.0 + math.Pow(10.0, (mid-r)/400.0))
		}
		if expectedRank > effectiveRank {
			low = mid
		} else {
			high = mid
		}
	}
	return (low + high) / 2.0
}

// CalcProblemPerformance は解いた問題の配点と推定難易度から問題パフォーマンスを算出する。
func CalcProblemPerformance(problems []ContestProblemInfo, solved map[string]model.ContestACRecord) float64 {
	k := len(problems)
	if k == 0 {
		return InitialInnerRating
	}

	totalScore := 0.0
	sumDiff := 0.0
	actualScore := 0.0
	for _, p := range problems {
		totalScore += float64(p.Score)
		sumDiff += p.Difficulty
		if _, ok := solved[p.ID]; ok {
			actualScore += float64(p.Score)
		}
	}
	avgScore := totalScore / float64(k)
	avgDiff := sumDiff / float64(k)
	target := actualScore + 0.25*avgScore

	low, high := -2000.0, 6000.0
	for iter := 0; iter < 60; iter++ {
		mid := (low + high) / 2.0
		expectedScore := (0.5 * avgScore) / (1.0 + math.Pow(10.0, (avgDiff-mid)/400.0))
		for _, p := range problems {
			expectedScore += float64(p.Score) / (1.0 + math.Pow(10.0, (p.Difficulty-mid)/400.0))
		}
		if expectedScore < target {
			low = mid
		} else {
			high = mid
		}
	}
	return (low + high) / 2.0
}

// ComputeEffectiveRanks は同点参加者に平均順位（effRanks）と表示順位（dispRanks）を割り当てる。
func ComputeEffectiveRanks(participants []model.ContestParticipant) ([]float64, []int) {
	n := len(participants)
	effRanks := make([]float64, n)
	dispRanks := make([]int, n)

	isSameRank := func(a, b model.ContestParticipant) bool {
		if a.Score != b.Score {
			return false
		}
		if a.LastAC == nil && b.LastAC == nil {
			return true
		}
		if a.LastAC != nil && b.LastAC != nil {
			return a.LastAC.Equal(*b.LastAC)
		}
		return false
	}

	i := 0
	for i < n {
		j := i + 1
		for j < n && isSameRank(participants[i], participants[j]) {
			j++
		}
		avgRank := float64(i+1+j) / 2.0
		for k := i; k < j; k++ {
			effRanks[k] = avgRank
			dispRanks[k] = i + 1
		}
		i = j
	}
	return effRanks, dispRanks
}

// ToPositiveRating は 400 未満を指数変換で正の値へ丸める。
func ToPositiveRating(raw float64) int {
	if raw < 400.0 {
		return int(math.Round(400.0 * math.Exp((raw-400.0)/400.0)))
	}
	return int(math.Round(raw))
}

func ClampFloat(v, minV, maxV float64) float64 {
	if v < minV {
		return minV
	}
	if v > maxV {
		return maxV
	}
	return v
}

// ApplyContestToStates は1コンテスト分の成績を states マップへ適用し、履歴レコードと更新対象ユーザー一覧を返す。
func ApplyContestToStates(
	c model.ContestBasicInfo,
	contestType string,
	participants []model.ContestParticipant,
	acMap map[string]map[string]model.ContestACRecord,
	problems []ContestProblemInfo,
	states map[string]*model.UserRatingState,
) ([]model.RatingHistoryInsert, []string) {
	n := len(participants)
	if n == 0 {
		return nil, nil
	}

	getState := func(userID string) *model.UserRatingState {
		if st, ok := states[userID]; ok {
			return st
		}
		st := &model.UserRatingState{InnerRating: InitialInnerRating}
		states[userID] = st
		return st
	}

	innerRatings := make([]float64, n)
	for idx, p := range participants {
		innerRatings[idx] = getState(p.UserID).InnerRating
	}

	// 問題難易度の推定
	probCopy := make([]ContestProblemInfo, len(problems))
	copy(probCopy, problems)
	for i := range probCopy {
		acCount := 0
		for _, p := range participants {
			if userACs, ok := acMap[p.UserID]; ok {
				if _, solved := userACs[probCopy[i].ID]; solved {
					acCount++
				}
			}
		}
		probCopy[i].Difficulty = EstimateProblemDifficulty(innerRatings, acCount, probCopy[i].Score)
	}

	effRanks, dispRanks := ComputeEffectiveRanks(participants)

	wRel := float64(n-1) / (float64(n-1) + 8.0)
	contestWeight := float64(n) / (float64(n) + 4.0)

	histories := make([]model.RatingHistoryInsert, 0, n)
	touchedUsers := make([]string, 0, n)

	for idx, p := range participants {
		st := getState(p.UserID)
		oldRating := st.Rating
		oldInner := st.InnerRating
		oldMatches := st.RatedMatches

		relPerf := CalcRelativePerformance(innerRatings, effRanks[idx])
		var perf float64
		if contestType == "heuristic" || len(probCopy) == 0 {
			perf = relPerf
		} else {
			probPerf := CalcProblemPerformance(probCopy, acMap[p.UserID])
			perf = wRel*relPerf + (1.0-wRel)*probPerf
		}
		perf = ClampFloat(perf, -400.0, 3600.0)

		baseAlpha := 1.0 / (math.Min(float64(oldMatches), 5.0)*0.6 + 2.0)
		colorStab := GetColorTier(oldRating, oldMatches).Stability
		alpha := baseAlpha * contestWeight * colorStab

		newInner := oldInner + alpha*(perf-oldInner)
		newMatches := oldMatches + 1

		newbiePenalty := 450.0 * math.Pow(0.55, float64(newMatches-1))
		newRating := ToPositiveRating(newInner - newbiePenalty)

		st.InnerRating = newInner
		st.Rating = newRating
		st.RatedMatches = newMatches
		if newRating > st.MaxRating {
			st.MaxRating = newRating
		}

		touchedUsers = append(touchedUsers, p.UserID)
		histories = append(histories, model.RatingHistoryInsert{
			ContestID:         c.ID,
			UserID:            p.UserID,
			Rank:              dispRanks[idx],
			ParticipantsCount: n,
			Score:             p.Score,
			Performance:       int(math.Round(perf)),
			OldRating:         oldRating,
			NewRating:         newRating,
			InnerRating:       newInner,
			RatedAt:           c.EndTime,
		})
	}

	return histories, touchedUsers
}
