import { describe, expect, it } from 'vitest';
import type { UserSummary } from '../../types/discoder';
import { buildRankedUsers, getRankBadge, getTopUsers } from './logic';

function createUser(overrides: Partial<UserSummary>): UserSummary {
  return {
    discord_id: '1',
    username: 'user1',
    display_name: 'User 1',
    avatar_url: '',
    role: 'user',
    rating: 1000,
    max_rating: 1000,
    color: 'Green',
    color_hex: '#008000',
    rated_matches: 1,
    total_ac: 10,
    registered_at: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

describe('users/logic', () => {
  const sampleUsers: UserSummary[] = [
    createUser({ discord_id: '1', username: 'alice', display_name: 'Alice', rating: 1200, max_rating: 1300, total_ac: 20, rated_matches: 3 }),
    createUser({ discord_id: '2', username: 'bob', display_name: 'Bob', rating: 1200, max_rating: 1200, total_ac: 15, rated_matches: 2 }),
    createUser({ discord_id: '3', username: 'charlie', display_name: 'Charlie', rating: 900, max_rating: 1400, total_ac: 30, rated_matches: 4 }),
    createUser({ discord_id: '4', username: 'dave', display_name: 'Dave', rating: 1500, max_rating: 1500, total_ac: 50, rated_matches: 0 }),
  ];

  it('rating 順では Unrated を下位に配置し、同点は同順位・次順位をスキップする', () => {
    const ranked = buildRankedUsers(sampleUsers, 'rating', true, '');

    expect(ranked.map((r) => [r.user.username, r.rank])).toEqual([
      ['alice', 1],
      ['bob', 1],
      ['charlie', 3],
      ['dave', 4],
    ]);
  });

  it('showUnrated=false のときは Unrated ユーザーを除外する', () => {
    const ranked = buildRankedUsers(sampleUsers, 'rating', false, '');
    expect(ranked.map((r) => r.user.username)).toEqual(['alice', 'bob', 'charlie']);
  });

  it('total_ac 順では Unrated ユーザーも累計 AC 順に上位へ並ぶ', () => {
    const ranked = buildRankedUsers(sampleUsers, 'total_ac', true, '');
    expect(ranked.map((r) => [r.user.username, r.rank])).toEqual([
      ['dave', 1],
      ['charlie', 2],
      ['alice', 3],
      ['bob', 4],
    ]);
  });

  it('検索クエリは全体順位を維持したまま display_name / username / discord_id で絞り込む', () => {
    const ranked = buildRankedUsers(sampleUsers, 'rating', true, 'char');
    expect(ranked).toHaveLength(1);
    expect(ranked[0].user.username).toBe('charlie');
    expect(ranked[0].rank).toBe(3);
  });

  it('getTopUsers は Rated 優先・レート降順で指定件数を返す', () => {
    const top2 = getTopUsers(sampleUsers, 2);
    expect(top2.map((u) => u.username)).toEqual(['alice', 'bob']);
  });

  it('getRankBadge は 1〜3 位にメダルを付与する', () => {
    expect(getRankBadge(1)).toBe('🥇 1');
    expect(getRankBadge(2)).toBe('🥈 2');
    expect(getRankBadge(3)).toBe('🥉 3');
    expect(getRankBadge(4)).toBe('4');
  });
});