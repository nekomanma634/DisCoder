package main

import (
	"encoding/json"
	"fmt"
	"log"
	"os"
	"path/filepath"
)

// 既存の languages.json をそのまま frontend/public/languages.json へ同期する
func exportSupportedLanguagesToWeb() error {
	// ※ languages.json がサブディレクトリ（例: sandbox/languages.json）にある場合はパスを調整してください
	srcPath := "languages.json"

	raw, err := os.ReadFile(srcPath)
	if err != nil {
		return fmt.Errorf("%s の読み込みに失敗しました: %w", srcPath, err)
	}
	if !json.Valid(raw) {
		return fmt.Errorf("%s のJSON形式が不正です", srcPath)
	}

	publicDir := filepath.Join("..", "frontend", "public")
	if err := os.MkdirAll(publicDir, os.ModePerm); err != nil {
		return err
	}

	dstPath := filepath.Join(publicDir, "languages.json")
	tmpPath := dstPath + ".tmp"
	if err := os.WriteFile(tmpPath, raw, 0644); err != nil {
		return err
	}
	if err := os.Rename(tmpPath, dstPath); err != nil {
		return err
	}

	log.Println("[INFO] [EXPORT] languages.json をフロントエンドへ同期しました。")
	return nil
}
