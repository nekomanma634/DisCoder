package judge

import "testing"

func TestParseScorerOutput(t *testing.T) {
	t.Run("単純な数値", func(t *testing.T) {
		score, msg, valid, err := ParseScorerOutput("123456\n")
		if err != nil || !valid || score != 123456 || msg != "" {
			t.Fatalf("unexpected: score=%v msg=%q valid=%v err=%v", score, msg, valid, err)
		}
	})

	t.Run("Score = 形式（ログ混在）", func(t *testing.T) {
		score, _, valid, err := ParseScorerOutput("debug log\nScore = 98765.5\n")
		if err != nil || !valid || score != 98765.5 {
			t.Fatalf("unexpected: score=%v valid=%v err=%v", score, valid, err)
		}
	})

	t.Run("JSON形式（valid=true・メッセージ付き）", func(t *testing.T) {
		score, msg, valid, err := ParseScorerOutput(`{"score": 4200, "valid": true, "message": "turns=10"}`)
		if err != nil || !valid || score != 4200 || msg != "turns=10" {
			t.Fatalf("unexpected: score=%v msg=%q valid=%v err=%v", score, msg, valid, err)
		}
	})

	t.Run("JSON形式（valid=false）", func(t *testing.T) {
		_, msg, valid, err := ParseScorerOutput(`{"score": 0, "valid": false, "message": "out of bounds"}`)
		if err != nil || valid || msg != "out of bounds" {
			t.Fatalf("unexpected: msg=%q valid=%v err=%v", msg, valid, err)
		}
	})

	t.Run("空出力はエラー", func(t *testing.T) {
		_, _, valid, err := ParseScorerOutput("   \n")
		if err == nil || valid {
			t.Fatalf("空出力はエラーかつ valid=false であるべき")
		}
	})
}

func TestIsolateTmpPath(t *testing.T) {
	got := IsolateTmpPath("g++ -O2 /host/main.cpp -o /tmp/a.out && /tmp/a.out", "/tmp/sub_123")
	want := "g++ -O2 /host/main.cpp -o /tmp/sub_123/a.out && /tmp/sub_123/a.out"
	if got != want {
		t.Errorf("got %q, want %q", got, want)
	}
}

func TestFormatExecTime(t *testing.T) {
	if got := FormatExecTime(500); got != "0.50 ms" {
		t.Errorf("got %q, want 0.50 ms", got)
	}
	if got := FormatExecTime(12400); got != "12 ms" {
		t.Errorf("got %q, want 12 ms", got)
	}
}
