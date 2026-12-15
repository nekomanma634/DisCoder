export interface RatingTier {
  readonly name: string;
  readonly min: number;
  readonly max: number;
  readonly rangeLabel: string;
  readonly stability: string;
  readonly color: string;
  readonly bg: string;
}

export const RATING_TIERS: readonly RatingTier[] = [
  { name: 'Gray', min: 0, max: 400, rangeLabel: '0 - 399', stability: '1.00', color: '#808080', bg: '#EBEBEB' },
  { name: 'Brown', min: 400, max: 800, rangeLabel: '400 - 799', stability: '1.00', color: '#804000', bg: '#E6D6C8' },
  { name: 'Green', min: 800, max: 1200, rangeLabel: '800 - 1199', stability: '0.96', color: '#008000', bg: '#CBE8CB' },
  { name: 'Cyan', min: 1200, max: 1600, rangeLabel: '1200 - 1599', stability: '0.92', color: '#00C0C0', bg: '#C6EFEF' },
  { name: 'Blue', min: 1600, max: 2000, rangeLabel: '1600 - 1999', stability: '0.88', color: '#0000FF', bg: '#CCD8FF' },
  { name: 'Yellow', min: 2000, max: 2400, rangeLabel: '2000 - 2399', stability: '0.85', color: '#C0C000', bg: '#F4F2B8' },
  { name: 'Orange', min: 2400, max: 2800, rangeLabel: '2400 - 2799', stability: '0.82', color: '#FF8000', bg: '#FFE0B8' },
  { name: 'Red', min: 2800, max: 4000, rangeLabel: '2800+', stability: '0.80', color: '#FF0000', bg: '#FFD0D0' },
];

export function getTierByRating(rating: number): RatingTier {
  for (let i = RATING_TIERS.length - 1; i >= 0; i--) {
    if (rating >= RATING_TIERS[i].min) return RATING_TIERS[i];
  }
  return RATING_TIERS[0];
}

export interface NextTierInfo {
  nextName: string;
  nextColor: string;
  nextMin: number;
  remaining: number;
  progress: number;
}

export function getNextTierInfo(rating: number): NextTierInfo | null {
  const currentIdx = RATING_TIERS.findIndex((b) => rating >= b.min && rating < b.max);
  if (currentIdx === -1 || currentIdx >= RATING_TIERS.length - 1) {
    return null;
  }
  const current = RATING_TIERS[currentIdx];
  const next = RATING_TIERS[currentIdx + 1];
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