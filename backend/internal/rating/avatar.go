package rating

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"

	"discoder/internal/fsutil"
)

// MirrorUserAvatar は Discord アバターをローカル (frontend/public/avatars/<public_id>.png) へミラーリングし、
// Discord URL / ID を含まない相対パス (例: "avatars/<public_id>.png?v=<sha8>") を返す。
func MirrorUserAvatar(
	publicDir string,
	publicID string,
	discordID string,
	discordAvatarHash string,
	hideAvatar bool,
	prevSourceHash string,
	prevAvatarFile string,
) (newSourceHash string, newAvatarFile string, err error) {
	if publicID == "" {
		return "", "", nil
	}

	avatarsDir := filepath.Join(publicDir, "avatars")
	dstPath := filepath.Join(avatarsDir, publicID+".png")

	// 非表示設定またはデフォルトアバターの場合はローカルファイルを削除して空文字を返す
	if hideAvatar || discordAvatarHash == "" {
		if rmErr := os.Remove(dstPath); rmErr != nil && !os.IsNotExist(rmErr) {
			return prevSourceHash, prevAvatarFile, rmErr
		}
		return "", "", nil
	}

	// Discord 側のアバターハッシュが変わっておらずローカルファイルも存在するなら再ダウンロードしない
	if discordAvatarHash == prevSourceHash && prevAvatarFile != "" {
		if _, statErr := os.Stat(dstPath); statErr == nil {
			return prevSourceHash, prevAvatarFile, nil
		}
	}

	// 静的 PNG として取得（アニメアイコンも1フレーム目のPNGとして軽量保存）
	cdnURL := fmt.Sprintf("https://cdn.discordapp.com/avatars/%s/%s.png?size=256", discordID, discordAvatarHash)
	imgBytes, err := fsutil.DownloadBytes(cdnURL)
	if err != nil {
		return prevSourceHash, prevAvatarFile, fmt.Errorf("アバター取得失敗: %w", err)
	}
	if len(imgBytes) == 0 {
		return prevSourceHash, prevAvatarFile, fmt.Errorf("空のアバターレスポンス")
	}

	if err := os.MkdirAll(avatarsDir, os.ModePerm); err != nil {
		return prevSourceHash, prevAvatarFile, err
	}
	if err := fsutil.WriteBytesAtomic(dstPath, imgBytes, 0644); err != nil {
		return prevSourceHash, prevAvatarFile, err
	}

	// Discord ハッシュではなく画像バイト列の SHA-256 先頭 8 桁をキャッシュバスターに使用
	sum := sha256.Sum256(imgBytes)
	version := hex.EncodeToString(sum[:4])

	return discordAvatarHash, fmt.Sprintf("avatars/%s.png?v=%s", publicID, version), nil
}
