import { COLORS } from '../../constants/tokens';
import type {
  ContestPhase,
  ContestSummary,
  ProblemMeta,
  RankingEntry,
} from '../../types/discoder';
import { formatTimeOnlyJp, getContestPhase } from '../../utils/format';

export interface ProblemStat {
  count: number;
  maxScore: number;
  sumScore: number;
  totalSubs: number;
}

export const PHASE_BADGE_CONFIG: Record<
  ContestPhase,
  { label: string; color: string; borderColor: string }
> = {
  active: { label: '開催中', color: COLORS.danger, borderColor: COLORS.danger },
  upcoming: { label: '開催予定', color: COLORS.link, borderColor: COLORS.link },
  ended: { label: '終了', color: COLORS.textSecondary, borderColor: COLORS.border },
};

const SCORE_MODE_LABELS: Record<string, string> = {
  relative_min: '相対スコア（最小化）',
  relative_max: '相対スコア（最大化）',
  absolute_max: '絶対スコア（合算）',
};

export function getScoreModeLabel(mode?: string): string {
  return (mode && SCORE_MODE_LABELS[mode]) || 'スコア最適化';
}

export function formatElapsed(
  startIso: string | undefined,
  acIso: string | null | undefined,
  isUpsolve?: boolean
): string {
  if (!acIso) return '-';
  if (isUpsolve) {
    const d = new Date(acIso);
    if (isNaN(d.getTime())) return '終了後';
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  }
  if (!startIso) return '-';
  const start = new Date(startIso).getTime();
  const ac = new Date(acIso).getTime();
  if (isNaN(start) || isNaN(ac)) return '-';
  if (ac < start) return formatTimeOnlyJp(acIso);

  const totalSec = Math.floor((ac - start) / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

export function groupAndSortContests(
  contests: ContestSummary[],
  query: string,
  now: number = Date.now()
): Record<ContestPhase, ContestSummary[]> {
  const keyword = query.trim().toLowerCase();

  const filtered = keyword
    ? contests.filter(
        (c) => c.title.toLowerCase().includes(keyword) || c.id.toLowerCase().includes(keyword)
      )
    : contests;

  const groups: Record<ContestPhase, ContestSummary[]> = {
    active: [],
    upcoming: [],
    ended: [],
  };

  for (const c of filtered) {
    groups[getContestPhase(c.start_time, c.end_time, now)].push(c);
  }

  // 開催中・予定は開始時刻の昇順（近い順）、終了済みは降順（新しい順）
  const byStartAsc = (a: ContestSummary, b: ContestSummary) =>
    new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
  const byStartDesc = (a: ContestSummary, b: ContestSummary) =>
    new Date(b.start_time).getTime() - new Date(a.start_time).getTime();

  groups.active.sort(byStartAsc);
  groups.upcoming.sort(byStartAsc);
  groups.ended.sort(byStartDesc);

  return groups;
}

export function splitHomeContests(
  contests: ContestSummary[],
  endedLimit = 6,
  now: number = Date.now()
): { activeOrUpcoming: ContestSummary[]; recentEnded: ContestSummary[] } {
  const upcoming: ContestSummary[] = [];
  const ended: ContestSummary[] = [];

  for (const c of contests) {
    if (getContestPhase(c.start_time, c.end_time, now) === 'ended') {
      ended.push(c);
    } else {
      upcoming.push(c);
    }
  }

  upcoming.sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
  ended.sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

  return {
    activeOrUpcoming: upcoming,
    recentEnded: ended.slice(0, endedLimit),
  };
}

export function computeProblemStats(
  problems: ProblemMeta[],
  entries: RankingEntry[]
): Record<string, ProblemStat> {
  const stats: Record<string, ProblemStat> = {};
  for (const p of problems) {
    stats[p.id] = { count: 0, maxScore: 0, sumScore: 0, totalSubs: 0 };
  }
  for (const entry of entries) {
    if (!entry.solved) continue;
    for (const [probId, sol] of Object.entries(entry.solved)) {
      if (!stats[probId]) {
        stats[probId] = { count: 0, maxScore: 0, sumScore: 0, totalSubs: 0 };
      }
      stats[probId].count += 1;
      stats[probId].sumScore += sol.score;
      if (sol.score > stats[probId].maxScore) {
        stats[probId].maxScore = sol.score;
      }
      stats[probId].totalSubs += sol.submission_count || 1;
    }
  }
  return stats;
}