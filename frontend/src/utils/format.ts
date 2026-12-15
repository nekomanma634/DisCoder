import type { ContestPhase } from '../types/discoder';

const pad2 = (n: number): string => String(n).padStart(2, '0');

export function getContestPhase(
  startIso?: string,
  endIso?: string,
  now: number = Date.now()
): ContestPhase {
  if (!startIso || !endIso) return 'upcoming';
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (isNaN(start) || isNaN(end)) return 'upcoming';
  if (now < start) return 'upcoming';
  if (now <= end) return 'active';
  return 'ended';
}

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** YYYY-MM-DD（空文字は '-'、不正日付は先頭10文字） */
export function formatDateOnlyOrDash(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso.slice(0, 10);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** YYYY-MM-DD（不正日付はそのまま返す） */
export function formatDateYmd(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

/** YYYY-MM-DD HH:mm（空文字は '-'） */
export function formatDateTimeYmdHm(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** YYYY-MM-DD HH:mm:ss */
export function formatDateTimeYmdHms(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}

/** ja-JP: YYYY/MM/DD HH:mm:ss */
export function formatDateTimeJp(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** ja-JP: YYYY/MM/DD(曜) HH:mm（空文字は '未設定'） */
export function formatDateTimeJpWithWeekday(iso: string): string {
  if (!iso) return '未設定';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** ja-JP: HH:mm:ss（空・null は '--:--:--'） */
export function formatTimeOnlyJp(iso: string | null | undefined): string {
  if (!iso) return '--:--:--';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/** HH:MM */
export function formatDurationHm(startIso: string, endIso: string): string {
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (isNaN(s) || isNaN(e) || e <= s) return '-';
  const mins = Math.round((e - s) / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${pad2(h)}:${pad2(m)}`;
}

/** X時間Y分 / X時間 / Y分 */
export function formatDurationJp(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (isNaN(start) || isNaN(end) || end <= start) return '-';

  const totalMinutes = Math.round((end - start) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes}分`;
  if (minutes === 0) return `${hours}時間`;
  return `${hours}時間${minutes}分`;
}

export const RATING_COLOR_BANDS = [
  { name: 'Gray', min: 0, max: 400, color: '#808080', bg: '#EBEBEB' },
  { name: 'Brown', min: 400, max: 800, color: '#804000', bg: '#E6D6C8' },
  { name: 'Green', min: 800, max: 1200, color: '#008000', bg: '#CBE8CB' },
  { name: 'Cyan', min: 1200, max: 1600, color: '#00C0C0', bg: '#C6EFEF' },
  { name: 'Blue', min: 1600, max: 2000, color: '#0000FF', bg: '#CCD8FF' },
  { name: 'Yellow', min: 2000, max: 2400, color: '#C0C000', bg: '#F4F2B8' },
  { name: 'Orange', min: 2400, max: 2800, color: '#FF8000', bg: '#FFE0B8' },
  { name: 'Red', min: 2800, max: 4000, color: '#FF0000', bg: '#FFD0D0' },
] as const;

export function getTierByRating(rating: number) {
  for (let i = RATING_COLOR_BANDS.length - 1; i >= 0; i--) {
    if (rating >= RATING_COLOR_BANDS[i].min) return RATING_COLOR_BANDS[i];
  }
  return RATING_COLOR_BANDS[0];
}

export function getNextTierInfo(rating: number) {
  const currentIdx = RATING_COLOR_BANDS.findIndex((b) => rating >= b.min && rating < b.max);
  if (currentIdx === -1 || currentIdx >= RATING_COLOR_BANDS.length - 1) {
    return null;
  }
  const current = RATING_COLOR_BANDS[currentIdx];
  const next = RATING_COLOR_BANDS[currentIdx + 1];
  const progress = Math.min(
    100,
    Math.max(0, ((rating - current.min) / (next.min - current.min)) * 100)
  );
  return {
    nextName: next.name,
    nextColor: next.color,
    nextMin: next.min,
    remaining: next.min - rating,
    progress,
  };
}