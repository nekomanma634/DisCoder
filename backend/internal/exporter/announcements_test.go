package exporter

import (
	"testing"

	"discoder/internal/model"
)

func TestParseAnnouncementMessage(t *testing.T) {
	cases := []struct {
		name      string
		input     string
		wantTag   string
		wantTitle string
		wantBody  string
	}{
		{
			name:      "角括弧タグと本文",
			input:     "[更新] **順位表を改善しました**\n詳細はこちらです。",
			wantTag:   "更新",
			wantTitle: "順位表を改善しました",
			wantBody:  "詳細はこちらです。",
		},
		{
			name:      "隅付き括弧タグのみ1行目",
			input:     "## 【重要】\n# メンテナンスのお知らせ\n21:00より実施します。",
			wantTag:   "重要",
			wantTitle: "メンテナンスのお知らせ",
			wantBody:  "21:00より実施します。",
		},
		{
			name:      "タグ無しはデフォルト告知",
			input:     "次回コンテスト開催\n奮ってご参加ください。",
			wantTag:   "告知",
			wantTitle: "次回コンテスト開催",
			wantBody:  "奮ってご参加ください。",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			tag, title, body := ParseAnnouncementMessage(tc.input)
			if tag != tc.wantTag || title != tc.wantTitle || body != tc.wantBody {
				t.Errorf("got (%q, %q, %q), want (%q, %q, %q)",
					tag, title, body, tc.wantTag, tc.wantTitle, tc.wantBody)
			}
		})
	}
}

func TestIsRankingEntriesEqual(t *testing.T) {
	tUTC := "2026-06-01T12:00:00Z"
	tJST := "2026-06-01T21:00:00+09:00"
	raw := 100.0

	a := []model.WebRankingEntry{
		{
			Rank:   1,
			UserID: "abc1234567",
			Handle: "alice",
			Score:  100,
			LastAC: &tUTC,
			Solved: map[string]model.WebSolvedProblem{
				"A": {Score: 100, RawScore: &raw, ACTime: tUTC},
			},
		},
	}
	b := []model.WebRankingEntry{
		{
			Rank:   1,
			UserID: "abc1234567",
			Handle: "alice",
			Score:  100,
			LastAC: &tJST,
			Solved: map[string]model.WebSolvedProblem{
				"A": {Score: 100, RawScore: &raw, ACTime: tJST},
			},
		},
	}

	if !IsRankingEntriesEqual(a, b) {
		t.Fatalf("同一時刻(UTC/JST)の等価なエントリは一致と判定されるべき")
	}

	b[0].Score = 200
	if IsRankingEntriesEqual(a, b) {
		t.Fatalf("スコア差異を検出できていない")
	}
}
