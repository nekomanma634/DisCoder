import type { UserSummary } from '../../types/discoder';

export type UserSortKey = 'rating' | 'max_rating' | 'total_ac' | 'rated_matches';

export interface RankedUserEntry {
  user: UserSummary;
  rank: number;
}

const RANK_BADGES: Record<number, string> = {
  1: '🥇 1',
  2: '🥈 2',
  3: '🥉 3',
};

const RANK_ROW_BG: Record<number, string> = {
  1: 'rgba(255, 215, 0, 0.10)',
  2: 'rgba(192, 192, 192, 0.12)',
  3: 'rgba(205, 127, 50, 0.08)',
};

export function getRankBadge(rank: number): string {
  return RANK_BADGES[rank] ?? String(rank);
}

export function getRowBgColor(rank: number): string | undefined {
  return RANK_ROW_BG[rank];
}

export function buildRankedUsers(
  rawUsers: UserSummary[],
  sortKey: UserSortKey,
  showUnrated: boolean,
  searchQuery: string
): RankedUserEntry[] {
  const users = [...rawUsers];
  const isRatingSort = sortKey === 'rating' || sortKey === 'max_rating';

  users.sort((a, b) => {
    // Unrated を下位に配置（現在レート・最高レート順のとき）
    if (isRatingSort) {
      const aRated = a.rated_matches > 0 ? 1 : 0;
      const bRated = b.rated_matches > 0 ? 1 : 0;
      if (aRated !== bRated) return bRated - aRated;
    }

    const diff = b[sortKey] - a[sortKey];
    if (diff !== 0) return diff;
    if (b.rating !== a.rating) return b.rating - a.rating;
    if (b.total_ac !== a.total_ac) return b.total_ac - a.total_ac;
    return a.display_name.localeCompare(b.display_name);
  });

  // 同スコアは同順位として番号付け
  const withRank: RankedUserEntry[] = [];
  for (let idx = 0; idx < users.length; idx++) {
    const u = users[idx];
    let rank = idx + 1;
    if (idx > 0) {
      const prev = users[idx - 1];
      const sameValue = prev[sortKey] === u[sortKey];
      const sameRated = !isRatingSort || (prev.rated_matches > 0) === (u.rated_matches > 0);
      if (sameValue && sameRated) {
        rank = withRank[idx - 1].rank;
      }
    }
    withRank.push({ user: u, rank });
  }

  const q = searchQuery.trim().toLowerCase();
  return withRank.filter(({ user }) => {
    if (!showUnrated && user.rated_matches === 0) return false;
    if (!q) return true;
    return (
      user.display_name.toLowerCase().includes(q) ||
      user.username.toLowerCase().includes(q) ||
      user.discord_id.includes(q)
    );
  });
}

export function getTopUsers(users: UserSummary[], limit = 10): UserSummary[] {
  return [...users]
    .sort((a, b) => {
      const aRated = a.rated_matches > 0 ? 1 : 0;
      const bRated = b.rated_matches > 0 ? 1 : 0;
      if (aRated !== bRated) return bRated - aRated;
      if (b.rating !== a.rating) return b.rating - a.rating;
      return b.total_ac - a.total_ac;
    })
    .slice(0, limit);
}