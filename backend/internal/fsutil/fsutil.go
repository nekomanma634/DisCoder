package fsutil

import (
	"archive/zip"
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"
)

// WriteJSONAtomic は一時ファイルへ書き出してからリネームすることで原子的に JSON を保存する。
func WriteJSONAtomic(filePath string, v any) error {
	data, err := json.MarshalIndent(v, "", "  ")
	if err != nil {
		return err
	}
	return WriteBytesAtomic(filePath, data, 0644)
}

// WriteBytesAtomic はバイト列を一時ファイル経由で原子的に保存する。
func WriteBytesAtomic(filePath string, data []byte, perm os.FileMode) error {
	tmpPath := filePath + ".tmp"
	if err := os.WriteFile(tmpPath, data, perm); err != nil {
		return err
	}
	return os.Rename(tmpPath, filePath)
}

// DownloadBytes は指定 URL からレスポンス本文をバイト列で取得する。
func DownloadBytes(url string) ([]byte, error) {
	resp, err := http.Get(url)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("bad status: %s", resp.Status)
	}
	return io.ReadAll(resp.Body)
}

// DownloadAttachment は指定 URL のファイルを dstPath へ保存する。
func DownloadAttachment(url, dstPath string) error {
	resp, err := http.Get(url)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("bad status: %s", resp.Status)
	}

	out, err := os.Create(dstPath)
	if err != nil {
		return err
	}
	defer out.Close()

	_, err = io.Copy(out, resp.Body)
	return err
}

// Unzip は Zip Slip 対策を行った上で ZIP ファイルを dest へ展開する。
func Unzip(src, dest string) error {
	r, err := zip.OpenReader(src)
	if err != nil {
		return err
	}
	defer r.Close()

	cleanDest := filepath.Clean(dest) + string(os.PathSeparator)
	for _, f := range r.File {
		fpath := filepath.Join(dest, f.Name)
		if !strings.HasPrefix(fpath, cleanDest) {
			return fmt.Errorf("不正なファイルパスが含まれています: %s", fpath)
		}

		if f.FileInfo().IsDir() {
			if err := os.MkdirAll(fpath, os.ModePerm); err != nil {
				return err
			}
			continue
		}

		if err := os.MkdirAll(filepath.Dir(fpath), os.ModePerm); err != nil {
			return err
		}

		if err := extractZipEntry(f, fpath); err != nil {
			return err
		}
	}
	return nil
}

func extractZipEntry(f *zip.File, dstPath string) error {
	outFile, err := os.OpenFile(dstPath, os.O_WRONLY|os.O_CREATE|os.O_TRUNC, f.Mode())
	if err != nil {
		return err
	}
	defer outFile.Close()

	rc, err := f.Open()
	if err != nil {
		return err
	}
	defer rc.Close()

	_, err = io.Copy(outFile, rc)
	return err
}

// ParseFrontmatter は Markdown 先頭の --- で囲まれたメタデータを小文字キーのマップへ解析する。
func ParseFrontmatter(filePath string) (map[string]string, error) {
	file, err := os.Open(filePath)
	if err != nil {
		return nil, err
	}
	defer file.Close()

	meta := make(map[string]string)
	scanner := bufio.NewScanner(file)

	inFrontmatter := false
	for scanner.Scan() {
		text := strings.TrimPrefix(scanner.Text(), "\xef\xbb\xbf")
		line := strings.TrimSpace(text)

		if !inFrontmatter {
			if line == "---" {
				inFrontmatter = true
			} else if line != "" {
				break
			}
			continue
		}

		if line == "---" {
			break
		}

		parts := strings.SplitN(line, ":", 2)
		if len(parts) == 2 {
			key := strings.TrimSpace(parts[0])
			val := strings.TrimSpace(parts[1])
			meta[strings.ToLower(key)] = val
		}
	}
	return meta, nil
}

// MoveFile は別ドライブ間でも動作するようコピー後に元ファイルを削除する。
func MoveFile(srcPath, dstPath string) error {
	if err := CopyFile(srcPath, dstPath); err != nil {
		return fmt.Errorf("ファイル移動に失敗: %w", err)
	}
	return os.Remove(srcPath)
}

// CopyFile はファイル単体を権限付きでコピーする。
func CopyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()

	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	defer out.Close()

	if _, err := io.Copy(out, in); err != nil {
		return err
	}

	if srcInfo, err := os.Stat(src); err == nil {
		_ = os.Chmod(dst, srcInfo.Mode())
	}
	return nil
}

// CopyDir はディレクトリを再帰的にコピーする。
func CopyDir(src, dst string) error {
	srcInfo, err := os.Stat(src)
	if err != nil {
		return err
	}
	if err := os.MkdirAll(dst, srcInfo.Mode()); err != nil {
		return err
	}

	entries, err := os.ReadDir(src)
	if err != nil {
		return err
	}

	for _, entry := range entries {
		srcPath := filepath.Join(src, entry.Name())
		dstPath := filepath.Join(dst, entry.Name())
		if entry.IsDir() {
			if err := CopyDir(srcPath, dstPath); err != nil {
				return err
			}
		} else {
			if err := CopyFile(srcPath, dstPath); err != nil {
				return err
			}
		}
	}
	return nil
}

// ParseSQLiteTime は SQLite の日時文字列を安全に time.Time へパースする。
func ParseSQLiteTime(raw string) (time.Time, bool) {
	layouts := []string{
		time.RFC3339Nano,
		time.RFC3339,
		"2006-01-02 15:04:05.999999999-07:00",
		"2006-01-02 15:04:05-07:00",
		"2006-01-02 15:04:05.999999999",
		"2006-01-02 15:04:05",
	}
	for _, layout := range layouts {
		if t, err := time.Parse(layout, raw); err == nil {
			return t, true
		}
	}
	return time.Time{}, false
}
