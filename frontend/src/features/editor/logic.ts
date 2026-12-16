import type { EditorDraft, EditorMode, ValidationIssue } from './types';

export const EDITOR_STORAGE_KEY = 'discoder_md_editor_draft_v1';

const VALID_PROBLEM_ID_REGEX = /^[a-zA-Z0-9_]+$/;
const VALID_CONTEST_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const DEFAULT_BODIES: Record<EditorMode, string> = {
  problem_algo: `### 問題文

整数 $A, B$ が与えられます。$A + B$ の値を出力してください。

### 制約

- $1 \\le A, B \\le 10^9$
- 入力はすべて整数

### 入力

入力は以下の形式で標準入力から与えられる。

\`\`\`text
A B
\`\`\`

### 出力

答えを整数で出力せよ。

---

### 入力例 1

\`\`\`text
2 3
\`\`\`

### 出力例 1

\`\`\`text
5
\`\`\`
`,
  problem_heuristic: `### 問題文

$N \\times N$ の盤面上で、条件を満たすようにスコアを最大化（または最小化）する経路を構築してください。

### 得点計算

各テストケースの生の評価値を $S$ としたとき、相対スコアは以下の式で算出されます。

$$
\\mathrm{Score} = \\mathrm{round}\\!\\left(10^9 \\times \\frac{S}{S_{\\max}}\\right)
$$

### 入力

\`\`\`text
N
c_{0,0} c_{0,1} ... c_{0,N-1}
...
\`\`\`

### 出力

操作列を 1 行ずつ標準出力へ出力してください。

### 入力生成方法

- $N$ は $[20, 50]$ の範囲から一様ランダムに選ばれる。
`,
  contest: `## コンテスト概要

DisCoder で開催する定期コンテストです。初心者から上級者までどなたでも参加できます。

### 配点・問題構成

| 問題 | 配点目安 |
| :--- | :---: |
| A | 100 |
| B | 200 |
| C | 300 |
| D | 400 |

### ルール・注意事項

- 使用可能な言語はホーム画面の「対応言語」一覧を参照してください。
- 開催時間内の提出のみレーティング算出対象となります。
- 終了後も Upsolve として提出可能です。
`,
};

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function createInitialDraft(now: Date = new Date()): EditorDraft {
  const start = new Date(now.getTime());
  start.setDate(start.getDate() + 1);
  start.setHours(21, 0, 0, 0);

  const end = new Date(start.getTime() + 100 * 60 * 1000); // 100分後

  const toLocalInput = (d: Date) =>
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`;

  return {
    mode: 'problem_algo',
    id: 'dbc001_a',
    title: 'はじめての足し算',
    body: DEFAULT_BODIES.problem_algo,
    contestId: 'dbc001',
    score: 100,
    timeLimit: 2.0,
    memoryLimit: 1024,
    scoreMode: 'relative_max',
    relativeScale: 1000000000,
    partialScoring: false,
    contestType: 'algorithm',
    startTimeLocal: toLocalInput(start),
    endTimeLocal: toLocalInput(end),
  };
}

/** datetime-local (YYYY-MM-DDTHH:mm) をバックエンドの /import_md 形式 (YYYY-MM-DD HH:mm:00) へ変換 */
export function formatBackendDateTime(localValue: string): string {
  const trimmed = localValue.trim();
  if (!trimmed) return '';
  const normalized = trimmed.replace('T', ' ');
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(normalized)) {
    return `${normalized}:00`;
  }
  return normalized;
}

/** 現在の編集内容からフロントマター付き Markdown 全文を生成する */
export function buildMarkdownDocument(draft: EditorDraft): string {
  const lines: string[] = ['---'];

  if (draft.mode === 'contest') {
    lines.push('type: contest');
    lines.push(`id: ${draft.id.trim()}`);
    lines.push(`title: ${draft.title.trim()}`);
    lines.push(`contest_type: ${draft.contestType}`);
    lines.push(`start_time: ${formatBackendDateTime(draft.startTimeLocal)}`);
    lines.push(`end_time: ${formatBackendDateTime(draft.endTimeLocal)}`);
  } else {
    lines.push('type: problem');
    lines.push(`id: ${draft.id.trim()}`);
    lines.push(`title: ${draft.title.trim()}`);
    if (draft.contestId.trim()) {
      lines.push(`contestid: ${draft.contestId.trim()}`);
    }
    if (draft.mode === 'problem_algo') {
      lines.push(`score: ${draft.score}`);
    }
    lines.push(`time_limit: ${draft.timeLimit}`);
    lines.push(`memory_limit: ${draft.memoryLimit}`);
  }

  lines.push('---');

  const body = draft.body.replace(/^\r?\n+/, '');
  return `${lines.join('\n')}\n\n${body}`;
}

/** 問題モード用の config.json 文字列を生成する（コンテストモード時は null） */
export function buildProblemConfigJson(draft: EditorDraft): string | null {
  if (draft.mode === 'contest') {
    return null;
  }

  if (draft.mode === 'problem_heuristic') {
    return JSON.stringify(
      {
        time_limit: draft.timeLimit,
        memory_limit: draft.memoryLimit,
        relative_scale: draft.relativeScale,
        partial_scoring: draft.partialScoring,
      },
      null,
      2
    );
  }

  return JSON.stringify(
    {
      score: draft.score,
      time_limit: draft.timeLimit,
      memory_limit: draft.memoryLimit,
    },
    null,
    2
  );
}

/** 入力値のバリデーションを行う */
export function validateDraft(draft: EditorDraft): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const id = draft.id.trim();
  const title = draft.title.trim();

  if (!id) {
    issues.push({ field: 'id', message: 'ID を入力してください。' });
  } else if (draft.mode === 'contest') {
    if (!VALID_CONTEST_ID_REGEX.test(id)) {
      issues.push({
        field: 'id',
        message: 'コンテスト ID は半角英数字・アンダースコア (_)・ハイフン (-) のみ使用できます。',
      });
    }
  } else if (!VALID_PROBLEM_ID_REGEX.test(id)) {
    issues.push({
      field: 'id',
      message: '問題 ID は半角英数字とアンダースコア (_) のみ使用できます。',
    });
  }

  if (!title) {
    issues.push({ field: 'title', message: 'タイトルを入力してください。' });
  }

  if (draft.mode === 'contest') {
    if (!draft.startTimeLocal || !draft.endTimeLocal) {
      issues.push({ field: 'time', message: '開始日時と終了日時を入力してください。' });
    } else {
      const start = new Date(draft.startTimeLocal).getTime();
      const end = new Date(draft.endTimeLocal).getTime();
      if (isNaN(start) || isNaN(end) || end <= start) {
        issues.push({ field: 'time', message: '終了日時は開始日時より後に設定してください。' });
      }
    }
  } else {
    if (!Number.isFinite(draft.timeLimit) || draft.timeLimit <= 0) {
      issues.push({ field: 'timeLimit', message: '実行時間制限は 0 より大きい値を指定してください。' });
    }
    if (!Number.isFinite(draft.memoryLimit) || draft.memoryLimit <= 0) {
      issues.push({ field: 'memoryLimit', message: 'メモリ制限は 1 以上の整数を指定してください。' });
    }
    if (draft.mode === 'problem_algo' && (!Number.isFinite(draft.score) || draft.score <= 0)) {
      issues.push({ field: 'score', message: '配点は 1 以上の整数を指定してください。' });
    }
    if (
      draft.mode === 'problem_heuristic' &&
      (!Number.isFinite(draft.relativeScale) || draft.relativeScale <= 0)
    ) {
      issues.push({ field: 'relativeScale', message: '相対スケールは 1 以上の整数を指定してください。' });
    }
  }

  return issues;
}

/** ダウンロード用のファイル名を生成する */
export function buildMarkdownFilename(draft: EditorDraft): string {
  const safeId = draft.id.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || 'untitled';
  if (draft.mode === 'contest') {
    return `${safeId}_contest.md`;
  }
  return `${safeId}_statement.md`;
}

/** 作成したファイルを登録するための Discord コマンド例を生成する */
export function buildDiscordCommandHint(draft: EditorDraft): { label: string; command: string } {
  const id = draft.id.trim() || '<ID>';
  const title = draft.title.trim() || '<タイトル>';

  if (draft.mode === 'contest') {
    return {
      label: 'Discord でコンテストを作成',
      command: `/import_md file:<${buildMarkdownFilename(draft)}> type:${draft.contestType}`,
    };
  }
  if (draft.mode === 'problem_heuristic') {
    return {
      label: 'Discord でヒューリスティック問題を登録',
      command: `/create_heuristic_problem name:${id} title:${title} score_mode:${draft.scoreMode}`,
    };
  }
  return {
    label: 'Discord で通常問題を登録',
    command: `/create_problem name:${id} title:${title}`,
  };
}