package store

import (
	"path/filepath"
	"testing"
	"time"

	"discoder/internal/model"
)

func openTestStore(t *testing.T) *Store {
	t.Helper()
	st, err := Open(filepath.Join(t.TempDir(), "test.db"))
	if err != nil {
		t.Fatalf("テスト用DBの初期化に失敗: %v", err)
	}
	t.Cleanup(func() {
		_ = st.Close()
	})
	return st
}

func TestDeleteContest(t *testing.T) {
	st := openTestStore(t)
	now := time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC)

	if _, err := st.RegisterUser("u1", "alice", "user"); err != nil {
		t.Fatal(err)
	}
	if err := st.RegisterContest("dbc001", "DBC 001", now, now.Add(2*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err := st.RegisterContest("dbc002", "DBC 002", now, now.Add(2*time.Hour)); err != nil {
		t.Fatal(err)
	}
	if err := st.RegisterProblem("dbc001_a", "Task A", "u1", 200); err != nil {
		t.Fatal(err)
	}
	if err := st.JoinContest("dbc001", "u1", false); err != nil {
		t.Fatal(err)
	}
	if _, _, err := st.AddScoreIfFirstAC("u1", "dbc001_a", "dbc001", false, now.Add(10*time.Minute)); err != nil {
		t.Fatal(err)
	}

	// dbc001 をレート確定済み状態にする
	states := map[string]*model.UserRatingState{
		"u1": {InnerRating: 650, Rating: 260, MaxRating: 260, RatedMatches: 1},
	}
	batches := []PendingContestRatingBatch{
		{
			ContestID:    "dbc001",
			TouchedUsers: []string{"u1"},
			Histories: []model.RatingHistoryInsert{
				{
					ContestID:         "dbc001",
					UserID:            "u1",
					Rank:              1,
					ParticipantsCount: 1,
					Score:             200,
					Performance:       700,
					OldRating:         0,
					NewRating:         260,
					InnerRating:       650,
					RatedAt:           now.Add(2 * time.Hour),
				},
			},
		},
	}
	if err := st.ApplyPendingRatingsTx(batches, states); err != nil {
		t.Fatal(err)
	}

	// レート計算済みコンテストの削除
	hadRating, err := st.DeleteContest("dbc001")
	if err != nil {
		t.Fatalf("DeleteContest 失敗: %v", err)
	}
	if !hadRating {
		t.Errorf("レート確定済みコンテストの削除では hadRating=true を期待したが false だった")
	}
	if st.IsContestExists("dbc001") {
		t.Errorf("削除後も dbc001 が存在している")
	}

	// 関連テーブルから dbc001 のレコードがすべて消えているか確認
	tables := []string{"rating_history", "ac_records", "contest_participants", "heuristic_submissions"}
	for _, tbl := range tables {
		var cnt int
		if err := st.db.QueryRow("SELECT COUNT(*) FROM "+tbl+" WHERE contest_id = ?", "dbc001").Scan(&cnt); err != nil {
			t.Fatalf("%s の件数確認失敗: %v", tbl, err)
		}
		if cnt != 0 {
			t.Errorf("%s に dbc001 のレコードが %d 件残っている", tbl, cnt)
		}
	}

	// 未レート計算コンテストの削除
	hadRating2, err := st.DeleteContest("dbc002")
	if err != nil {
		t.Fatalf("DeleteContest(dbc002) 失敗: %v", err)
	}
	if hadRating2 {
		t.Errorf("未レート計算コンテストの削除では hadRating=false を期待したが true だった")
	}
}

func TestRemoveProblemFromContest(t *testing.T) {
	st := openTestStore(t)
	now := time.Date(2026, 6, 1, 12, 0, 0, 0, time.UTC)

	_, err := st.RegisterUser("u1", "alice", "user")
	_ = st.RegisterContest("dbc001", "DBC 001", now, now.Add(2*time.Hour))
	_ = st.RegisterProblem("p1", "Task 1", "u1", 100)
	_ = st.RegisterProblem("p2", "Task 2", "u1", 300)
	_ = st.RegisterProblem("p3", "Task 3", "u1", 200)
	_ = st.JoinContest("dbc001", "u1", false)

	// 本番 AC (p1: 100点, p2: 300点) + Upsolve AC (p3: 200点)
	_, _, _ = st.AddScoreIfFirstAC("u1", "p1", "dbc001", false, now.Add(5*time.Minute))
	_, _, _ = st.AddScoreIfFirstAC("u1", "p2", "dbc001", false, now.Add(10*time.Minute))
	_, _, _ = st.AddScoreIfFirstAC("u1", "p3", "dbc001", true, now.Add(3*time.Hour))

	hadRating, err := st.RemoveProblemFromContest("dbc001", "p2")
	if err != nil {
		t.Fatalf("RemoveProblemFromContest 失敗: %v", err)
	}
	if hadRating {
		t.Errorf("未レート確定コンテストでは hadRating=false を期待")
	}

	// 本番スコアが 400 -> 100 に再集計されているか確認
	official, err := st.GetContestRanking("dbc001", false)
	if err != nil {
		t.Fatal(err)
	}
	if len(official) != 1 || official[0].Score != 100 {
		t.Fatalf("本番スコア再集計結果が不正: %+v", official)
	}

	// Upsolve 込みスコアが 600 -> 300 に再集計されているか確認
	overall, err := st.GetContestRanking("dbc001", true)
	if err != nil {
		t.Fatal(err)
	}
	if len(overall) != 1 || overall[0].Score != 300 {
		t.Fatalf("全体スコア再集計結果が不正: %+v", overall)
	}

	// AC 記録から p2 のみが消え、p1 は残っているか確認
	acMap, err := st.GetContestACRecords("dbc001", false)
	if err != nil {
		t.Fatal(err)
	}
	if _, existsP2 := acMap["u1"]["p2"]; existsP2 {
		t.Errorf("p2 の AC 記録が削除されていない")
	}
	if _, existsP1 := acMap["u1"]["p1"]; !existsP1 {
		t.Errorf("p1 の AC 記録まで削除されている")
	}

	// 問題プール自体は維持されているか確認
	if !st.IsProblemExists("p2") {
		t.Errorf("問題プールから p2 が消えてしまっている")
	}
}

func TestDeleteProblemFromPool(t *testing.T) {
	st := openTestStore(t)

	if err := st.RegisterProblem("p_pool", "Pool Task", "u1", 100); err != nil {
		t.Fatal(err)
	}
	if !st.IsProblemExists("p_pool") {
		t.Fatalf("p_pool が登録されていない")
	}

	if err := st.DeleteProblemFromPool("p_pool"); err != nil {
		t.Fatalf("DeleteProblemFromPool 失敗: %v", err)
	}
	if st.IsProblemExists("p_pool") {
		t.Errorf("削除後も p_pool が問題プールに残っている")
	}
}
