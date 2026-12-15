package store

import (
	"database/sql"
	"fmt"
	"log"

	_ "github.com/glebarez/go-sqlite"
)

// Store は SQLite データベース操作を集約するリポジトリ。
type Store struct {
	db *sql.DB
}

// Open は SQLite へ接続し、テーブル作成とマイグレーションを実行する。
func Open(dbPath string) (*Store, error) {
	db, err := sql.Open("sqlite", dbPath)
	if err != nil {
		return nil, fmt.Errorf("データベース接続失敗: %w", err)
	}

	s := &Store{db: db}
	if err := s.initSchema(); err != nil {
		_ = db.Close()
		return nil, err
	}
	if err := s.migrate(); err != nil {
		_ = db.Close()
		return nil, err
	}

	log.Println("データベース (SQLite) の初期化が完了しました。")
	return s, nil
}

// Close は DB 接続を閉じる。
func (s *Store) Close() error {
	if s.db == nil {
		return nil
	}
	return s.db.Close()
}

func (s *Store) initSchema() error {
	ddlList := []struct {
		name string
		sql  string
	}{
		{
			name: "users",
			sql: `CREATE TABLE IF NOT EXISTS users (
				discord_id TEXT PRIMARY KEY,
				username TEXT NOT NULL,
				role TEXT NOT NULL,
				registered_at DATETIME NOT NULL
			);`,
		},
		{
			name: "problems",
			sql: `CREATE TABLE IF NOT EXISTS problems (
				name TEXT PRIMARY KEY,
				title TEXT NOT NULL,
				author_id TEXT NOT NULL,
				score INTEGER DEFAULT 100,
				created_at DATETIME NOT NULL
			);`,
		},
		{
			name: "contests",
			sql: `CREATE TABLE IF NOT EXISTS contests (
				id TEXT PRIMARY KEY,
				title TEXT NOT NULL,
				start_time DATETIME NOT NULL,
				end_time DATETIME NOT NULL,
				ranking_finalized INTEGER NOT NULL DEFAULT 0,
				created_at DATETIME NOT NULL
			);`,
		},
		{
			name: "contest_participants",
			sql: `CREATE TABLE IF NOT EXISTS contest_participants (
				contest_id TEXT NOT NULL,
				user_id TEXT NOT NULL,
				score INTEGER DEFAULT 0,
				joined_at DATETIME NOT NULL,
				PRIMARY KEY (contest_id, user_id)
			);`,
		},
		{
			name: "ac_records",
			sql: `CREATE TABLE IF NOT EXISTS ac_records (
				user_id TEXT,
				problem_id TEXT,
				contest_id TEXT,
				ac_time DATETIME,
				PRIMARY KEY (user_id, problem_id, contest_id)
			);`,
		},
		{
			name: "rating_history",
			sql: `CREATE TABLE IF NOT EXISTS rating_history (
				contest_id TEXT NOT NULL,
				user_id TEXT NOT NULL,
				rank INTEGER NOT NULL,
				participants_count INTEGER NOT NULL,
				score INTEGER NOT NULL,
				performance INTEGER NOT NULL,
				old_rating INTEGER NOT NULL,
				new_rating INTEGER NOT NULL,
				inner_rating REAL NOT NULL,
				rated_at DATETIME NOT NULL,
				PRIMARY KEY (contest_id, user_id)
			);`,
		},
		{
			name: "heuristic_submissions",
			sql: `CREATE TABLE IF NOT EXISTS heuristic_submissions (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				contest_id TEXT NOT NULL,
				problem_id TEXT NOT NULL,
				user_id TEXT NOT NULL,
				total_raw_score REAL NOT NULL,
				case_scores_json TEXT NOT NULL,
				is_upsolve INTEGER NOT NULL DEFAULT 0,
				submitted_at DATETIME NOT NULL
			);
			CREATE INDEX IF NOT EXISTS idx_hsub_contest_user
				ON heuristic_submissions (contest_id, problem_id, user_id, is_upsolve);`,
		},
	}

	for _, ddl := range ddlList {
		if _, err := s.db.Exec(ddl.sql); err != nil {
			return fmt.Errorf("%s テーブルの作成に失敗: %w", ddl.name, err)
		}
	}
	return nil
}

func (s *Store) migrate() error {
	migrations := []struct {
		table string
		col   string
		sql   string
	}{
		{"contests", "ranking_finalized", "ALTER TABLE contests ADD COLUMN ranking_finalized INTEGER NOT NULL DEFAULT 0"},
		{"users", "display_name", "ALTER TABLE users ADD COLUMN display_name TEXT NOT NULL DEFAULT ''"},
		{"users", "avatar_url", "ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT ''"},
		{"users", "rating", "ALTER TABLE users ADD COLUMN rating INTEGER NOT NULL DEFAULT 0"},
		{"users", "inner_rating", "ALTER TABLE users ADD COLUMN inner_rating REAL NOT NULL DEFAULT 800.0"},
		{"users", "max_rating", "ALTER TABLE users ADD COLUMN max_rating INTEGER NOT NULL DEFAULT 0"},
		{"users", "rated_matches", "ALTER TABLE users ADD COLUMN rated_matches INTEGER NOT NULL DEFAULT 0"},
		{"contests", "rating_calculated", "ALTER TABLE contests ADD COLUMN rating_calculated INTEGER NOT NULL DEFAULT 0"},
		{"contest_participants", "upsolve_score", "ALTER TABLE contest_participants ADD COLUMN upsolve_score INTEGER NOT NULL DEFAULT 0"},
		{"contest_participants", "joined_after_end", "ALTER TABLE contest_participants ADD COLUMN joined_after_end INTEGER NOT NULL DEFAULT 0"},
		{"ac_records", "is_upsolve", "ALTER TABLE ac_records ADD COLUMN is_upsolve INTEGER NOT NULL DEFAULT 0"},
		{"contests", "contest_type", "ALTER TABLE contests ADD COLUMN contest_type TEXT NOT NULL DEFAULT 'algorithm'"},
		{"problems", "problem_type", "ALTER TABLE problems ADD COLUMN problem_type TEXT NOT NULL DEFAULT 'algorithm'"},
		{"problems", "score_mode", "ALTER TABLE problems ADD COLUMN score_mode TEXT NOT NULL DEFAULT 'absolute_max'"},
	}

	for _, m := range migrations {
		if err := s.addColumnIfMissing(m.table, m.col, m.sql); err != nil {
			return fmt.Errorf("マイグレーション失敗 (%s.%s): %w", m.table, m.col, err)
		}
	}
	return nil
}

func (s *Store) hasColumn(tableName, colName string) (bool, error) {
	rows, err := s.db.Query("PRAGMA table_info(" + tableName + ")")
	if err != nil {
		return false, err
	}
	defer rows.Close()

	for rows.Next() {
		var cid int
		var name, ctype string
		var notnull, pk int
		var dfltValue sql.NullString
		if err := rows.Scan(&cid, &name, &ctype, &notnull, &dfltValue, &pk); err != nil {
			return false, err
		}
		if name == colName {
			return true, nil
		}
	}
	return false, nil
}

func (s *Store) addColumnIfMissing(tableName, colName, alterSQL string) error {
	exists, err := s.hasColumn(tableName, colName)
	if err != nil {
		return err
	}
	if !exists {
		if _, err := s.db.Exec(alterSQL); err != nil {
			return err
		}
		log.Printf("[DB] %s テーブルに %s カラムを追加しました。\n", tableName, colName)
	}
	return nil
}
