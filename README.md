# DisCoder

Discord のスラッシュコマンドから問題の登録・提出・ジャッジ・順位集計を行い、問題文や順位表を静的 Web サイト（GitHub Pages 等）へ出力する競技プログラミングプラットフォームです。

通常のアルゴリズムコンテスト（ABC 形式）と、採点プログラム（Scorer）を用いたヒューリスティックコンテスト（AHC 形式）の両方に対応しています。

---

## 主な機能

- **Discord 完結の提出・運営フロー**
  - ユーザー登録、コンテスト参加、ソースコード添付による提出、順位表確認まで Discord 上のスラッシュコマンドで操作できます。
  - 開催期間外の提出は自動で Upsolve 扱いとなり、本番順位およびレーティングには影響しません。
- **アルゴリズム / ヒューリスティック両対応ジャッジ**
  - **アルゴリズム形式**: `in/`・`out/` のテストケース比較による `AC` / `WA` / `TLE` / `MLE` / `RE` / `CE` 判定。
  - **ヒューリスティック形式**: 問題ごとに添付した Scorer プログラムで各ケースを採点。絶対スコア合算（`absolute_max`）および AHC 方式の相対スコア（`relative_max` / `relative_min`、1ケース $10^9$ 点基準）に対応しています。
- **軽量 C ランナーによる実行時間・メモリ計測**
  - Docker サンドボックスコンテナ（`discoder-sandbox`）内にビルドした C 製ラッパー（`discoder-runner`）経由で解答プロセスを直接 `fork` / `exec` し、`CLOCK_MONOTONIC` と `getrusage` で実時間・CPU時間・最大 RSS を計測します。
- **IRT ベースのレーティング算出**
  - 参加人数・参加者のレート帯・問題難易度（ヒューリスティック回は順位ベースの相対パフォーマンス）を用いたレーティング計算と、全終了コンテストからの再計算（`/recalc_ratings`）を備えています。
- **静的フロントエンド出力 & GitHub Pages 自動同期**
  - 問題文・順位表・ユーザー成績・お知らせ・対応言語一覧を `frontend/public/` 配下の JSON / Markdown として書き出します。
  - `.env` で有効化するとデータ更新を検知して自動で `git push` を実行し、GitHub Actions（`.github/workflows/pages.yml`）または `npm run deploy` 経由で GitHub Pages を更新します。

---

## ディレクトリ構成

```text
.
├── .github/
│   └── workflows/
│       └── pages.yml         # GitHub Pages 自動テスト・ビルド・デプロイ
├── backend/                  # Go 製 Discord Bot・ジャッジ・集計・Git同期
│   ├── main.go               # DI・起動・グレースフルシャットダウン
│   ├── go.mod / go.sum       # Go モジュール定義・依存チェックサム
│   ├── languages.json        # 対応言語・コンパイル/実行コマンド定義
│   ├── .env                  # 環境変数設定（Git管理外）
│   └── internal/
│       ├── config/           # .env / languages.json 読み込み・設定パース
│       ├── discord/          # スラッシュコマンド定義・ロール同期・機能別ハンドラ（user / submit / problem / contest）
│       ├── exporter/         # frontend/public/ 向け JSON / Markdown 出力（contests / users / languages / announcements）
│       ├── fsutil/           # 原子的 JSON 書き出し・ZIP 展開・Frontmatter 解析・ファイル/日時ユーティリティ
│       ├── judge/            # Docker サンドボックス・C 計測ランナー・通常/HC 共通ジャッジ・Scorer 解析
│       ├── model/            # 全ドメイン型・Web 出力 DTO
│       ├── rating/           # 色帯定義・IRT 計算コア（純粋関数）・レーティング更新/プロフィール同期
│       ├── store/            # SQLite 初期化・マイグレーション統合・ドメイン別リポジトリ
│       └── syncer/           # 汎用スケジューラ・GitHub / GitHub Pages 自動同期
└── frontend/                 # React + TypeScript + Vite + MUI v7
    ├── .oxlintrc.json        # Oxlint 設定・レイヤー依存境界ルール
    ├── vitest.config.ts      # Vitest 単体テスト設定
    ├── public/               # バックエンドから出力される公開用データ
    │   ├── contests/         # コンテスト一覧・問題文・順位表 JSON
    │   ├── users/            # ユーザー一覧・個別戦績 JSON
    │   ├── announcements.json
    │   └── languages.json
    └── src/
        ├── api/              # 公開 JSON / Markdown 取得クライアント（discoderApi）
        ├── components/       # 汎用 UI プリミティブ（Panel, ErrorBoundary, SearchField 等）
        ├── constants/        # SSOT 定数（rating, routes, tokens）
        ├── features/         # ドメイン別モジュール（announcements, contests, guides, home, users）
        ├── hooks/            # カスタムフック（useAsyncData, useClipboard）
        ├── pages/            # ルートに対応する薄いページコンポーネント
        ├── theme/            # MUI テーマ定義（discoderTheme）
        ├── types/            # 共通型定義（discoder.ts）
        ├── utils/            # 共通 fetch（HTML誤取得ガード付き）・日時/数値フォーマット
        └── App.tsx           # HashRouter・ThemeProvider・ErrorBoundary・遅延読み込み
```

---

## バックエンド設計方針

`cd backend && go run .` の起動互換性を維持しつつ、標準 Go レイアウト（`internal/`）に基づいたレイヤー分割構成を採用しています。

- **依存性注入（DI）とグローバル状態の排除**
  - DB 接続・設定・ジャッジキュー・スケジューラ等のグローバル変数を廃止し、`main.go` で各コンポーネントを生成・注入する単方向依存に整理しています。
- **SQLite スキーマ・マイグレーションの統合とリポジトリ分割（`internal/store`）**
  - 通常・レーティング・ヒューリスティックの全テーブル初期化とカラム追加マイグレーションを `store.Open` へ一本化し、クエリをドメイン別リポジトリ（`user`, `problem`, `contest`, `standing`, `rating`）へ分割しています。
- **ジャッジ共通基盤とグレースフルシャットダウン（`internal/judge`, `internal/syncer`）**
  - アルゴリズム形式とヒューリスティック形式で共通する `/tmp` 作業領域の分離・Docker 内コンパイル・`discoder-runner` による実行およびタイムアウト監視を `internal/judge/exec.go` へ統合しています。
  - 終了シグナル（`SIGINT` / `SIGTERM`）受信時に、スケジューラ・Git 自動同期・ジャッジワーカー・Discord セッション・DB 接続・ログファイルを順序立てて安全に停止します。
- **機能別ハンドラ分割と権限・応答の共通化（`internal/discord`）**
  - スラッシュコマンド処理を `user` / `submit` / `problem` / `contest` の 4 ファイルへ分割し、`Admin` / `Staff` 権限チェックと Ephemeral 応答ヘルパーを共通化しています。
  - DM チャンネル作成は実際に DM 通知を行う `/submit`・`/test_problem` 時のみに遅延し、DM 受信設定に関わらず他コマンドが動作するようにしています。
- **純粋ロジック分離と単体テスト（`go test ./...`）**
  - IRT レーティング計算（`internal/rating`）、Scorer 出力解析・実行時間フォーマット（`internal/judge`）、お知らせ構文解析・ランキング差分比較（`internal/exporter`）、設定間隔パーサー（`internal/config`）、DB 削除・再集計処理（`internal/store`）を自動テストで検証しています。

---

## フロントエンド設計方針

保守性と拡張性を高めるため、フロントエンドは **Feature ベースアーキテクチャ** を採用しています。

- **単方向レイヤー依存（Oxlint による自動検証）**
  - `.oxlintrc.json` の `no-restricted-imports` により、`pages → features → components / hooks / api / theme → utils / constants / types` の依存方向を強制しています。
- **データ取得の抽象化とレースコンディション対策**
  - 公開データの取得パスと整形処理は `src/api/discoderApi.ts` に集約し、`src/utils/fetch.ts` で 404 HTML フォールバックの誤パースを防いでいます。
  - `useAsyncData` フックが `AbortController` による自動キャンセルを管理し、画面やコンテスト切替時の古いレスポンス上書きを防止します。
- **単一情報源（SSOT）と MUI テーマ管理**
  - レート帯・色・安定係数は `src/constants/rating.ts` のみをマスターとし、レーティング推移グラフ・進捗バー・仕様ドキュメントのすべてがここを参照します。
  - ルートパスは `src/constants/routes.ts`、配色とダイアログ／コンポーネント既定スタイルは `src/constants/tokens.ts` と `src/theme/theme.ts` に統一しています。
- **コード分割とエラー耐性**
  - 全ページコンポーネントとホーム画面のモーダル（KaTeX を含むガイド／お知らせ）を `React.lazy` + `Suspense` で遅延読み込みし、初期バンドルサイズを抑えています。
  - `ErrorBoundary` をアプリ全体とルート領域の 2 階層に配置し、ルート遷移時に自動リセットされるようにしています。
- **純粋ロジック分離と単体テスト（Vitest）**
  - ユーザー順位計算（同率順位・Unrated 下位配置）、コンテスト分類、問題別統計、経過時間フォーマット、レーティングチャートの幾何計算を純粋関数として分離し、Vitest で自動テストしています。

---

## 動作要件

- **Go** 1.21 以上
- **Node.js** 18 以上（フロントエンドのビルド・テスト・デプロイ用）
- **Docker**（ジャッジ用 Ubuntu コンテナの起動・実行に使用）
- **Git**（自動同期機能を使う場合）

---

## セットアップ

### 1. リポジトリの取得

```bash
git clone <repository-url>
cd <repository-name>
```

### 2. バックエンドの設定（`.env`）

`backend/.env` を作成し、必要な環境変数を設定します。

```env
# Discord Botのトークンをここに貼り付けます
DISCORD_TOKEN=ABCDEFG1234567890

# adminの設定(discordユーザーid)
OWNER_ID=1234568

# 動かすワーカーの数
WORKER_COUNT=2

# ランキングのフロントエンド自動出力間隔 (例: 30s, 10m, 1h / 無効化は off)
RANKING_UPDATE_INTERVAL=10m

# アナウンスとリンクするチャンネルID
ANNOUNCEMENT_CHANNEL_ID=123456789

# GitHub / GitHub Pages 自動同期の有効化 (true で有効、false で無効)
AUTO_GIT_PUSH=true

# 自動同期のチェック間隔（秒数 または "1m" / "30s" 形式。最小10秒）
AUTO_GIT_PUSH_INTERVAL=5m

# 以下は省略可（未指定時は現在のブランチ・origin・リポジトリルートを自動検出）
GIT_BRANCH=main
GIT_REMOTE=origin
AUTO_DEPLOY_GH_PAGES=true
```

- `AUTO_GIT_PUSH=false` の間は `frontend/public/` へのファイル出力のみ行われ、Git 操作やデプロイは一切実行されません。ローカルでの動作確認時は `false` のまま運用してください。
- 自動コミット時は安全のため `.env` および `*.db` が自動的にステージング対象から除外されます。

### 3. バックエンドの起動・検証

```bash
cd backend
go mod tidy

# 静的解析
go vet ./...

# 単体テスト実行
go test -v ./...

# ビルド確認
go build .

# 起動
go run .
```

初回起動時に対話プロンプトが表示され、`discoder-sandbox` コンテナの作成、`languages.json` に定義された各言語コンパイラのインストール、および計測ランナー（`/usr/local/bin/discoder-runner`）のビルドが自動で行われます。

### 4. フロントエンドの起動・検証

```bash
cd frontend
npm install

# 開発サーバー起動 (HMR)
npm run dev

# Lint チェック（Oxlint・依存境界ルール含む）
npm run lint

# 単体テスト実行 (Vitest)
npm test

# 型チェック + 本番ビルド (tsc -b && vite build)
npm run build
```

---

## コンテスト開催の手順

初回起動後、最初の管理者ユーザーに `admin` ロールを付与してから運営操作を行います。

### アルゴリズムコンテスト（通常形式）

1. `/create_problem` で問題文（`.md`）・テストケース（`in/` と `out/` を含む `.zip`）・任意で `config.json` を登録
2. `/test_problem` で想定解を実行し、判定・実行時間を確認
3. フロントマター付き Markdown を `/import_md` で読み込みコンテストを作成
4. `/add_problem` で問題をコンテストに紐づけ、`/publish_contest` で Web 側へ出力

**コンテスト定義 Markdown の例（`contest.md`）:**

```markdown
---
type: contest
id: dbc001
title: Discoder Beginner Contest 001
start_time: 2026-12-20 21:00:00
end_time: 2026-12-20 22:40:00
---

コンテストの概要文をここに記述します。
```

**`config.json` の例（省略可）:**

```json
{
  "score": 200,
  "time_limit": 2.0,
  "memory_limit": 256
}
```

### ヒューリスティックコンテスト（AHC 形式）

正解出力（`out/`）の代わりに、入力ファイルと解答出力を受け取ってスコアを返す採点プログラム（`scorer`）を添付します。

1. `/create_heuristic_problem` で問題文・入力のみの `testcases.zip`（`.in` または `.txt`）・`scorer`（`.py` / `.cpp` / `.go` / `.rs` 等）・`score_mode` を指定して登録
2. `/test_problem` でサンプル解を提出し、スコア計算と制約違反時の `WA` 判定を確認
3. `/import_md` で `type: ヒューリスティック (AHC形式)` を選んでコンテストを作成（フロントマターに `contest_type: heuristic` と書いても可）
4. `/add_problem` と `/publish_contest` で公開

**Scorer プログラムの仕様:**
- ジャッジから `scorer <入力ファイルパス> <解答出力ファイルパス>` の引数で呼び出されます。
- 制約違反・不正出力の場合は終了コード `1`（非0）で終了すると `WA` 扱いとなり、標準エラー出力の先頭が理由として通知されます。
- 正常終了時は以下のいずれかの形式で標準出力へスコアを出力します。

```text
123456
Score = 123456
{"score": 123456, "valid": true, "message": "optional info"}
```

**ヒューリスティック用 `config.json` の例（省略可）:**

```json
{
  "time_limit": 2.0,
  "memory_limit": 512,
  "relative_scale": 1000000000,
  "partial_scoring": false
}
```

---

## Discord コマンド一覧

### 参加者向け

| コマンド | 説明 |
| :--- | :--- |
| `/register` | ユーザー登録（初回のみ） |
| `/profile` | 自分の登録情報と現在のロールを確認 |
| `/join_contest contest:<ID>` | 指定したコンテストにエントリー |
| `/submit contest:<ID> problem:<ID> file:<添付>` | ソースコードを提出（終了後は Upsolve 提出） |
| `/contest_ranking contest:<ID> [mode]` | 順位表を表示（`official` / `overall`） |

### 運営・管理者向け（Staff / Admin）

| コマンド | 権限 | 説明 |
| :--- | :--- | :--- |
| `/create_problem` | Staff+ | 通常問題を新規登録 |
| `/create_heuristic_problem` | Staff+ | Scorer 付きヒューリスティック問題を新規登録 |
| `/list_problems` | Staff+ | 登録済み問題の一覧を表示 |
| `/add_problem problem:<ID> contest:<ID>` | Staff+ | 既存の問題をコンテストに追加 |
| `/import_md file:<.md> [type]` | Staff+ | メタデータ付き Markdown からコンテスト・問題を作成 |
| `/publish_contest contest:<ID>` | Staff+ | 問題・順位表 JSON を `frontend/public/` へ出力 |
| `/recalc_ratings` | Staff+ | 全終了コンテストのレーティングを再計算して同期 |
| `/test_problem problem:<ID> file:<添付>` | Admin | 想定解などの検証実行（順位・レートに無影響） |
| `/set_role target:<User> role:<role>` | Admin | ユーザーのロール（`admin` / `staff` / `user`）を変更 |
| `/sandbox action:<action>` | Admin | ジャッジ用コンテナの操作（`status` / `start` / `stop` / `delete`） |
| `/delete_contest contest:<ID> confirm:<ID>` | Admin | コンテストをDB・ファイル・Web公開データから完全削除 |
| `/delete_problem problem:<ID> confirm:<ID> [contest]` | Admin | 問題をプールまたは指定コンテストから削除 |

---

## 言語の追加・変更

対応言語は `backend/languages.json` で管理されています。拡張子をキーとしてパッケージ名・確認コマンド・コンパイルコマンド・実行コマンドを記述すると、起動時のコンテナセットアップと提出時の言語判別に自動反映されます。