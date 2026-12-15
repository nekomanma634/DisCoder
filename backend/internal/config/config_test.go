package config

import (
	"testing"
	"time"
)

func TestParseRankingUpdateInterval(t *testing.T) {
	if d, ok := ParseRankingUpdateInterval(""); !ok || d != 10*time.Minute {
		t.Errorf("空文字: got (%v, %v), want (10m, true)", d, ok)
	}
	if _, ok := ParseRankingUpdateInterval("off"); ok {
		t.Errorf("off は無効になるべき")
	}
	if d, ok := ParseRankingUpdateInterval("30s"); !ok || d != 30*time.Second {
		t.Errorf("30s: got (%v, %v)", d, ok)
	}
	if d, ok := ParseRankingUpdateInterval("15"); !ok || d != 15*time.Minute {
		t.Errorf("数値のみ(15): got (%v, %v), want (15m, true)", d, ok)
	}
}

func TestParseSyncInterval(t *testing.T) {
	if got := ParseSyncInterval("5", time.Minute); got != 10*time.Second {
		t.Errorf("最小値クランプ: got %v, want 10s", got)
	}
	if got := ParseSyncInterval("2m", time.Minute); got != 2*time.Minute {
		t.Errorf("2m: got %v, want 2m", got)
	}
	if got := ParseSyncInterval("invalid", 45*time.Second); got != 45*time.Second {
		t.Errorf("不正値フォールバック: got %v, want 45s", got)
	}
}
