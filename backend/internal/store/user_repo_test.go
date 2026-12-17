package store

import (
	"errors"
	"testing"
)

func TestValidateHandleAndRegistration(t *testing.T) {
	st := openTestStore(t)

	if _, err := ValidateHandle("a"); !errors.Is(err, ErrInvalidHandle) {
		t.Errorf("1文字ハンドルは ErrInvalidHandle であるべき")
	}
	if _, err := ValidateHandle("bad@name"); !errors.Is(err, ErrInvalidHandle) {
		t.Errorf("@ を含むハンドルは ErrInvalidHandle であるべき")
	}

	pid1, err := st.RegisterUser("111111", "NekoPlayer", "user")
	if err != nil {
		t.Fatalf("RegisterUser 失敗: %v", err)
	}
	if len(pid1) != 10 {
		t.Errorf("public_id は10桁hexを期待したが %q", pid1)
	}

	// 大文字小文字違いの重複を弾く
	if _, err := st.RegisterUser("222222", "nekoplayer", "user"); !errors.Is(err, ErrHandleTaken) {
		t.Errorf("重複ハンドルは ErrHandleTaken を期待したが %v", err)
	}

	// ハンドル変更しても public_id は変わらない
	if _, err := st.UpdateUserHandle("111111", "RenamedHero"); err != nil {
		t.Fatalf("UpdateUserHandle 失敗: %v", err)
	}
	u, err := st.GetUserByDiscordID("111111")
	if err != nil || u == nil {
		t.Fatalf("GetUserByDiscordID 失敗: %v", err)
	}
	if u.PublicID != pid1 || u.Handle != "RenamedHero" {
		t.Errorf("期待と不一致: %+v", u)
	}
}
