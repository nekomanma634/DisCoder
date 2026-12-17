import { describe, expect, it } from 'vitest';
import type { ContestSummary, ProblemMeta, RankingEntry } from '../../types/discoder';
import {
  computeProblemStats,
  formatElapsed,
  getScoreModeLabel,
  groupAndSortContests,
  splitHomeContests,
} from './logic';

describe('contests/logic', () => {
  const NOW = new Date('2026-06-15T12:00:00Z').getTime();

  const contests: ContestSummary[] = [
    { id: 'c_ended_old', title: 'Old Ended', start_time: '2026-06-01T10:00:00Z', end_time: '2026-06-01T12:00:00Z' },
    { id: 'c_ended_new', title: 'New Ended', start_time: '2026-06-10T10:00:00Z', end_time: '2026-06-10T12:00:00Z' },
    { id: 'c_active', title: 'Active Contest', start_time: '2026-06-15T11:00:00Z', end_time: '2026-06-15T13:00:00Z' },
    { id: 'c_up_late', title: 'Upcoming Later', start_time: '2026-06-25T10:00:00Z', end_time: '2026-06-25T12:00:00Z' },
    { id: 'c_up_soon', title: 'Upcoming Soon', start_time: '2026-06-16T10:00:00Z', end_time: '2026-06-16T12:00:00Z' },
  ];

  it('groupAndSortContests は開催中・予定を昇順、終了済みを降順で振り分ける', () => {
    const grouped = groupAndSortContests(contests, '', NOW);

    expect(grouped.active.map((c) => c.id)).toEqual(['c_active']);
    expect(grouped.upcoming.map((c) => c.id)).toEqual(['c_up_soon', 'c_up_late']);
    expect(grouped.ended.map((c) => c.id)).toEqual(['c_ended_new', 'c_ended_old']);
  });

  it('groupAndSortContests は ID / タイトルの部分一致で絞り込む', () => {
    const grouped = groupAndSortContests(contests, 'SOON', NOW);
    expect(grouped.upcoming.map((c) => c.id)).toEqual(['c_up_soon']);
    expect(grouped.active).toEqual([]);
    expect(grouped.ended).toEqual([]);
  });

  it('splitHomeContests は終了コンテストを指定件数に切り詰める', () => {
    const { activeOrUpcoming, recentEnded } = splitHomeContests(contests, 1, NOW);
    expect(activeOrUpcoming.map((c) => c.id)).toEqual(['c_active', 'c_up_soon', 'c_up_late']);
    expect(recentEnded.map((c) => c.id)).toEqual(['c_ended_new']);
  });

  it('formatElapsed は本番経過時間 (MM:SS / H:MM:SS) と Upsolve 日付 (MM/DD) を出し分ける', () => {
    expect(formatElapsed('2026-06-15T12:00:00Z', '2026-06-15T12:05:09Z', false)).toBe('05:09');
    expect(formatElapsed('2026-06-15T12:00:00Z', '2026-06-15T13:02:03Z', false)).toBe('1:02:03');
    expect(formatElapsed('2026-06-15T12:00:00Z', '2026-06-20T05:00:00Z', true)).toBe('06/20');
    expect(formatElapsed('2026-06-15T12:00:00Z', null, false)).toBe('-');
  });

  it('computeProblemStats は正解者数・最高点・合計点・提出回数を正しく集計する', () => {
    const problems: ProblemMeta[] = [
      { id: 'A', title: 'Task A', score: 100, time_limit: 2, memory_limit: 256 },
      { id: 'B', title: 'Task B', score: 200, time_limit: 2, memory_limit: 256 },
    ];
    const entries: RankingEntry[] = [
      {
        rank: 1,
        user_id: 'uid1',
        handle: 'u1',
        score: 300,
        last_ac: '2026-06-15T12:10:00Z',
        solved: {
          A: { score: 100, submission_count: 2, ac_time: '2026-06-15T12:05:00Z' },
          B: { score: 200, ac_time: '2026-06-15T12:10:00Z' },
        },
      },
      {
        rank: 2,
        user_id: 'uid2',
        handle: 'u2',
        score: 80,
        last_ac: '2026-06-15T12:15:00Z',
        solved: {
          A: { score: 80, submission_count: 3, ac_time: '2026-06-15T12:15:00Z' },
        },
      },
    ];

    const stats = computeProblemStats(problems, entries);
    expect(stats.A).toEqual({ count: 2, maxScore: 100, sumScore: 180, totalSubs: 5 });
    expect(stats.B).toEqual({ count: 1, maxScore: 200, sumScore: 200, totalSubs: 1 });
  });

  it('getScoreModeLabel は既知モードとフォールバック文字列を返す', () => {
    expect(getScoreModeLabel('relative_max')).toBe('相対スコア（最大化）');
    expect(getScoreModeLabel('unknown_mode')).toBe('スコア最適化');
  });
});