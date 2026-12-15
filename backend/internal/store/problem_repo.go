package store

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"time"

	"discoder/internal/model"
)

func (s *Store) RegisterProblem(name, title, authorID string, score int) error {
	_, err := s.db.Exec(
		`INSERT INTO problems (name, title, author_id, score, created_at) VALUES (?, ?, ?, ?, ?)`,
		name, title, authorID, score, time.Now(),
	)
	return err
}

func (s *Store) IsProblemExists(name string) bool {
	var dummy string
	return s.db.QueryRow("SELECT name FROM problems WHERE name = ?", name).Scan(&dummy) == nil
}

func (s *Store) GetProblemList() ([]model.ProblemData, error) {
	rows, err := s.db.Query("SELECT name, title, author_id, score, created_at FROM problems ORDER BY created_at DESC")
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var problems []model.ProblemData
	for rows.Next() {
		var p model.ProblemData
		if err := rows.Scan(&p.Name, &p.Title, &p.AuthorID, &p.Score, &p.CreatedAt); err != nil {
			return nil, err
		}
		problems = append(problems, p)
	}
	return problems, nil
}

func (s *Store) UpsertHeuristicProblem(name, title, authorID, scoreMode string) error {
	if !s.IsProblemExists(name) {
		_ = s.RegisterProblem(name, title, authorID, 0)
	}

	res, err := s.db.Exec(`
		UPDATE problems
		SET title = ?, score = 0, problem_type = 'heuristic', score_mode = ?
		WHERE name = ?
	`, title, scoreMode, name)
	if err != nil {
		return err
	}
	if affected, err := res.RowsAffected(); err == nil && affected == 0 {
		return fmt.Errorf("problems テーブルへの登録に失敗しました (name=%s)", name)
	}
	return nil
}

// LoadProblemHeuristicConfig は問題ディレクトリの config.json からヒューリスティック設定を読み込む。
func LoadProblemHeuristicConfig(contestID, problemID string) model.HeuristicConfigMeta {
	cfg := model.HeuristicConfigMeta{
		ProblemType:   "algorithm",
		ScoreMode:     "absolute_max",
		RelativeScale: 1000000000,
		TimeLimit:     2.0,
		MemoryLimit:   1024,
	}

	paths := []string{filepath.Join("problems", problemID, "config.json")}
	if contestID != "" {
		paths = append([]string{filepath.Join("contests", contestID, "problems", problemID, "config.json")}, paths...)
	}

	for _, p := range paths {
		if data, err := os.ReadFile(p); err == nil {
			_ = json.Unmarshal(data, &cfg)
			break
		}
	}
	if cfg.RelativeScale <= 0 {
		cfg.RelativeScale = 1000000000
	}
	if cfg.ScoreMode == "" {
		cfg.ScoreMode = "absolute_max"
	}
	return cfg
}
