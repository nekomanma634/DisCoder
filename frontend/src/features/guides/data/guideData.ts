export type GuideKey = 'howto' | 'commands' | 'hosting' | 'languages' | 'rating' | 'rules' | null;

export const GUIDE_TITLES: Record<Exclude<GuideKey, null>, string> = {
  howto: '参加・提出の手順',
  commands: 'コマンドチートシート',
  hosting: 'コンテスト開催の手引き',
  rating: 'レーティング仕様',
  rules: 'ジャッジ・提出ルール',
  languages: '対応言語・実行環境',
};

export const DISCORD_QUICK_COMMANDS = [
  { cmd: '/register handle:<希望名>', note: 'ユーザー登録' },
  { cmd: '/join_contest contest:<ID>', note: '参加登録' },
  { cmd: '/submit contest:<ID> problem:<ID>', note: '提出' },
] as const;

export const DOCUMENT_LINKS: readonly { key: Exclude<GuideKey, null>; label: string }[] = [
  { key: 'howto', label: '参加・提出の手順' },
  { key: 'commands', label: 'コマンドチートシート' },
  { key: 'hosting', label: 'コンテスト開催の手引き' },
  { key: 'rating', label: 'レーティング仕様' },
  { key: 'rules', label: 'ジャッジ・提出ルール' },
];

export const JUDGE_STATUSES = [
  { code: 'AC', color: '#1a7f37', bg: '#dafbe1', desc: '正解（すべてのテストケースを通過）' },
  { code: 'WA', color: '#9a6700', bg: '#fff8c5', desc: '不正解（出力が期待値と一致しない）' },
  { code: 'TLE', color: '#9a6700', bg: '#fff8c5', desc: '実行時間制限超過' },
  { code: 'RE', color: '#cf222e', bg: '#ffebe9', desc: '実行時エラーまたはメモリ制限超過' },
  { code: 'CE', color: '#57606a', bg: '#eaeef2', desc: 'コンパイルエラー' },
] as const;

export interface CommandSheetItem {
  syntax: string;
  copyText: string;
  role?: 'Staff+' | 'Admin';
  desc: string;
}

export const USER_COMMAND_SHEET: readonly CommandSheetItem[] = [
  {
    syntax: '/register handle:<希望名>',
    copyText: '/register handle:',
    desc: 'Web 公開用の希望ハンドルネーム（2〜20文字・重複不可）で登録します。Discord のユーザー名・ID は公開されません',
  },
  {
    syntax: '/change_handle handle:<新しい希望名>',
    copyText: '/change_handle handle:',
    desc: 'Web サイトに表示されるハンドルネームを変更します（公開プロフィール URL は維持されます）',
  },
  {
    syntax: '/toggle_avatar visible:<true|false>',
    copyText: '/toggle_avatar visible:',
    desc: 'Web サイト上でのアイコン画像の公開／非表示を切り替えます（公開時はサーバー経由で保存・配信）',
  },
  {
    syntax: '/profile',
    copyText: '/profile',
    desc: '自分のハンドルネーム・公開プロフィール ID・ロール・レート・アイコン表示設定を確認します',
  },
  {
    syntax: '/join_contest contest:<ID>',
    copyText: '/join_contest contest:',
    desc: '指定したコンテストにエントリーします',
  },
  {
    syntax: '/submit contest:<ID> problem:<ID> file:<添付>',
    copyText: '/submit contest: problem:',
    desc: 'ソースコードを提出します（開始前は不可・終了後は未エントリーでも Upsolve 提出可）',
  },
  {
    syntax: '/contest_ranking contest:<ID> [mode]',
    copyText: '/contest_ranking contest:',
    desc: '順位表を表示します。mode 省略時は本番順位表、overall で終了後込みを表示',
  },
];

export const ADMIN_COMMAND_SHEET: readonly CommandSheetItem[] = [
  {
    syntax: '/create_heuristic_problem name title statement testcases scorer score_mode [config]',
    copyText: '/create_heuristic_problem',
    role: 'Staff+',
    desc: 'Scorer 付きのヒューリスティック問題を新規登録します',
  },
  {
    syntax: '/create_problem name title statement testcases [config]',
    copyText: '/create_problem',
    role: 'Staff+',
    desc: '問題文 (.md) とテストケース (.zip) から問題を新規登録します',
  },
  {
    syntax: '/list_problems',
    copyText: '/list_problems',
    role: 'Staff+',
    desc: '登録済みの問題一覧を表示します',
  },
  {
    syntax: '/add_problem problem:<ID> contest:<ID>',
    copyText: '/add_problem problem: contest:',
    role: 'Staff+',
    desc: '既存の問題を指定したコンテストに追加します',
  },
  {
    syntax: '/import_md file:<.md> [type]',
    copyText: '/import_md',
    role: 'Staff+',
    desc: 'メタデータ付き Markdown からコンテストや問題を自動構築します',
  },
  {
    syntax: '/publish_contest contest:<ID>',
    copyText: '/publish_contest contest:',
    role: 'Staff+',
    desc: '指定コンテストの問題・順位表を Web サイトへ公開・更新します',
  },
  {
    syntax: '/recalc_ratings',
    copyText: '/recalc_ratings',
    role: 'Staff+',
    desc: '全終了コンテストのレートを頭から再計算し、ユーザー情報を Web 同期します',
  },
  {
    syntax: '/test_problem problem:<ID> file:<添付>',
    copyText: '/test_problem problem:',
    role: 'Admin',
    desc: '問題のテストケースに対して想定解などを検証実行します（順位・レートに無影響）',
  },
  {
    syntax: '/set_role target:<User> role:<admin|staff|user>',
    copyText: '/set_role',
    role: 'Admin',
    desc: 'ユーザーの権限ロールを変更します',
  },
  {
    syntax: '/sandbox action:<status|start|stop|delete>',
    copyText: '/sandbox action:status',
    role: 'Admin',
    desc: 'ジャッジ用 Docker サンドボックスコンテナの状態確認・起動・停止・削除を行います',
  },
  {
    syntax: '/delete_contest contest:<ID> confirm:<ID>',
    copyText: '/delete_contest contest:',
    role: 'Admin',
    desc: '指定コンテストを DB・ファイル・Web 公開データから完全削除します（confirm に同じ ID を再入力）',
  },
  {
    syntax: '/delete_problem problem:<ID> confirm:<ID> [contest]',
    copyText: '/delete_problem problem:',
    role: 'Admin',
    desc: '問題をプールから削除します。contest 指定時はそのコンテスト内からのみ除外し順位表・レートを再計算します',
  },
];