import { describe, expect, it } from 'vitest';
import {
  buildDiscordCommandHint,
  buildMarkdownDocument,
  buildMarkdownFilename,
  buildProblemConfigJson,
  createInitialDraft,
  formatBackendDateTime,
  validateDraft,
} from './logic';

describe('editor/logic', () => {
  it('datetime-local の値をバックエンド形式 (YYYY-MM-DD HH:mm:00) へ変換する', () => {
    expect(formatBackendDateTime('2026-12-20T21:00')).toBe('2026-12-20 21:00:00');
    expect(formatBackendDateTime('2026-12-20T21:00:30')).toBe('2026-12-20 21:00:30');
    expect(formatBackendDateTime('')).toBe('');
  });

  it('コンテストモードで必須フロントマター付き Markdown を生成する', () => {
    const draft = {
      ...createInitialDraft(new Date('2026-12-17T09:00:00')),
      mode: 'contest' as const,
      id: 'dbc010',
      title: 'DBC 010',
      contestType: 'heuristic' as const,
      startTimeLocal: '2026-12-20T21:00',
      endTimeLocal: '2026-12-20T22:40',
      body: '## 概要\nテストです。',
    };

    const md = buildMarkdownDocument(draft);
    expect(md).toContain('type: contest');
    expect(md).toContain('id: dbc010');
    expect(md).toContain('title: DBC 010');
    expect(md).toContain('contest_type: heuristic');
    expect(md).toContain('start_time: 2026-12-20 21:00:00');
    expect(md).toContain('end_time: 2026-12-20 22:40:00');
    expect(buildProblemConfigJson(draft)).toBeNull();
    expect(buildMarkdownFilename(draft)).toBe('dbc010_contest.md');
  });

  it('アルゴリズム問題モードで statement.md と config.json を生成する', () => {
    const draft = {
      ...createInitialDraft(),
      mode: 'problem_algo' as const,
      id: 'dbc010_a',
      title: 'Sum',
      contestId: 'dbc010',
      score: 200,
      timeLimit: 2.5,
      memoryLimit: 512,
      body: '本文テスト',
    };

    const md = buildMarkdownDocument(draft);
    expect(md).toContain('type: problem');
    expect(md).toContain('contestid: dbc010');
    expect(md).toContain('score: 200');

    const cfg = JSON.parse(buildProblemConfigJson(draft)!);
    expect(cfg).toEqual({ score: 200, time_limit: 2.5, memory_limit: 512 });
    expect(buildMarkdownFilename(draft)).toBe('dbc010_a_statement.md');
  });

  it('ヒューリスティック問題モードで専用 config.json とコマンドヒントを生成する', () => {
    const draft = {
      ...createInitialDraft(),
      mode: 'problem_heuristic' as const,
      id: 'dhc001_a',
      title: 'Routing',
      scoreMode: 'relative_min' as const,
      relativeScale: 1000000000,
      partialScoring: true,
      timeLimit: 3.0,
      memoryLimit: 512,
    };

    const cfg = JSON.parse(buildProblemConfigJson(draft)!);
    expect(cfg).toEqual({
      time_limit: 3.0,
      memory_limit: 512,
      relative_scale: 1000000000,
      partial_scoring: true,
    });
    expect(buildDiscordCommandHint(draft).command).toContain('score_mode:relative_min');
  });

  it('不正な ID や逆転したコンテスト時刻をバリデーションで検出する', () => {
    const invalidProblem = {
      ...createInitialDraft(),
      mode: 'problem_algo' as const,
      id: 'bad-id!',
      title: '',
      score: 0,
    };
    const probIssues = validateDraft(invalidProblem);
    expect(probIssues.map((i) => i.field)).toEqual(['id', 'title', 'score']);

    const invalidContest = {
      ...createInitialDraft(),
      mode: 'contest' as const,
      id: 'dbc001',
      title: 'Test',
      startTimeLocal: '2026-12-20T22:00',
      endTimeLocal: '2026-12-20T21:00',
    };
    const contestIssues = validateDraft(invalidContest);
    expect(contestIssues.map((i) => i.field)).toEqual(['time']);
  });
});