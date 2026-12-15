package rating

import (
	"testing"
	"time"

	"discoder/internal/model"
)

func TestGetColorTier(t *testing.T) {
	if tier := GetColorTier(1500, 0); tier.Name != "Unrated" {
		t.Fatalf("ratedMatches=0 は Unrated であるべきだが %s を返した", tier.Name)
	}

	cases := []struct {
		rating int
		want   string
	}{
		{0, "Gray"},
		{399, "Gray"},
		{400, "Brown"},
		{800, "Green"},
		{1200, "Cyan"},
		{1600, "Blue"},
		{2000, "Yellow"},
		{2400, "Orange"},
		{2800, "Red"},
		{3500, "Red"},
	}

	for _, tc := range cases {
		if got := GetColorTier(tc.rating, 1).Name; got != tc.want {
			t.Errorf("rating=%d: got %s, want %s", tc.rating, got, tc.want)
		}
	}
}

func TestComputeEffectiveRanks(t *testing.T) {
	t1 := time.Date(2026, 6, 1, 12, 10, 0, 0, time.UTC)
	participants := []model.ContestParticipant{
		{UserID: "u1", Score: 300, LastAC: &t1},
		{UserID: "u2", Score: 300, LastAC: &t1},
		{UserID: "u3", Score: 100, LastAC: &t1},
		{UserID: "u4", Score: 0, LastAC: nil},
		{UserID: "u5", Score: 0, LastAC: nil},
	}

	eff, disp := ComputeEffectiveRanks(participants)

	wantEff := []float64{1.5, 1.5, 3.0, 4.5, 4.5}
	wantDisp := []int{1, 1, 3, 4, 4}

	for i := range participants {
		if eff[i] != wantEff[i] || disp[i] != wantDisp[i] {
			t.Errorf("idx=%d: got (eff=%.1f, disp=%d), want (eff=%.1f, disp=%d)",
				i, eff[i], disp[i], wantEff[i], wantDisp[i])
		}
	}
}

func TestToPositiveRating(t *testing.T) {
	if got := ToPositiveRating(400.0); got != 400 {
		t.Errorf("raw=400: got %d, want 400", got)
	}
	if got := ToPositiveRating(850.6); got != 851 {
		t.Errorf("raw=850.6: got %d, want 851", got)
	}
	if got := ToPositiveRating(0.0); got <= 0 || got >= 400 {
		t.Errorf("raw=0: 0 < rating < 400 を期待したが %d を返した", got)
	}
}

func TestApplyContestToStates(t *testing.T) {
	endTime := time.Date(2026, 6, 1, 14, 0, 0, 0, time.UTC)
	t1 := endTime.Add(-30 * time.Minute)
	t2 := endTime.Add(-10 * time.Minute)

	contest := model.ContestBasicInfo{ID: "dbc001", Title: "DBC001", EndTime: endTime}
	participants := []model.ContestParticipant{
		{UserID: "u1", Username: "alice", Score: 300, LastAC: &t1},
		{UserID: "u2", Username: "bob", Score: 100, LastAC: &t2},
		{UserID: "u3", Username: "charlie", Score: 0, LastAC: nil},
	}
	acMap := map[string]map[string]model.ContestACRecord{
		"u1": {
			"A": {ProblemID: "A", Score: 100, ACTime: t1},
			"B": {ProblemID: "B", Score: 200, ACTime: t1},
		},
		"u2": {
			"A": {ProblemID: "A", Score: 100, ACTime: t2},
		},
	}
	problems := []ContestProblemInfo{
		{ID: "A", Score: 100},
		{ID: "B", Score: 200},
	}

	states := make(map[string]*model.UserRatingState)
	histories, touched := ApplyContestToStates(contest, "algorithm", participants, acMap, problems, states)

	if len(histories) != 3 || len(touched) != 3 {
		t.Fatalf("履歴件数=3 を期待したが histories=%d, touched=%d", len(histories), len(touched))
	}
	if !(histories[0].Performance > histories[1].Performance && histories[1].Performance > histories[2].Performance) {
		t.Errorf("順位順のパフォーマンス単調性が崩れている: %+v", histories)
	}
	if states["u1"].RatedMatches != 1 || states["u1"].MaxRating != states["u1"].Rating {
		t.Errorf("初回参加後の状態が不正: %+v", states["u1"])
	}
}
