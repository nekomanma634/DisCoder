import { getTierByRating, RATING_TIERS, type RatingTier } from '../../constants/rating';
import type { RatingHistoryItem } from '../../types/discoder';

export const RATING_CHART_DIMENSIONS = {
  width: 820,
  height: 420,
  pad: { top: 20, right: 64, bottom: 44, left: 48 },
} as const;

export const RATING_PLOT_W =
  RATING_CHART_DIMENSIONS.width -
  RATING_CHART_DIMENSIONS.pad.left -
  RATING_CHART_DIMENSIONS.pad.right;

export const RATING_PLOT_H =
  RATING_CHART_DIMENSIONS.height -
  RATING_CHART_DIMENSIONS.pad.top -
  RATING_CHART_DIMENSIONS.pad.bottom;

export interface ChartPoint {
  x: number;
  y: number;
  tier: RatingTier;
  item: RatingHistoryItem;
  sliceX: number;
  sliceW: number;
  showXAxisLabel: boolean;
}

export interface ChartBandRect {
  name: string;
  color: string;
  bg: string;
  yTop: number;
  height: number;
  showLabel: boolean;
}

export interface ChartGeometry {
  yMin: number;
  yMax: number;
  yTicks: { value: number; y: number }[];
  bands: ChartBandRect[];
  points: ChartPoint[];
  polylineStr: string;
  highestY: number;
  highestTier: RatingTier;
}

export function computeRatingChartGeometry(
  history: RatingHistoryItem[],
  maxRating: number
): ChartGeometry {
  const { pad } = RATING_CHART_DIMENSIONS;
  const peakRating = Math.max(...history.map((h) => h.new_rating), maxRating, 400);
  const yMax = Math.max(1200, Math.ceil((peakRating + 250) / 400) * 400);
  const yMin = 0;

  const getX = (idx: number) => {
    if (history.length === 1) return pad.left + RATING_PLOT_W / 2;
    const innerPad = Math.min(44, RATING_PLOT_W * 0.07);
    return pad.left + innerPad + (idx / (history.length - 1)) * (RATING_PLOT_W - innerPad * 2);
  };

  const getY = (val: number) =>
    pad.top + RATING_PLOT_H - ((val - yMin) / (yMax - yMin)) * RATING_PLOT_H;

  const rawPoints = history.map((item, idx) => ({
    x: getX(idx),
    y: getY(item.new_rating),
    tier: getTierByRating(item.new_rating),
    item,
  }));

  const labelStep = Math.ceil(rawPoints.length / 6);

  const points: ChartPoint[] = rawPoints.map((p, idx) => {
    let sliceX: number;
    let sliceW: number;
    if (rawPoints.length === 1) {
      sliceX = pad.left;
      sliceW = RATING_PLOT_W;
    } else {
      const left = idx === 0 ? pad.left : (rawPoints[idx - 1].x + p.x) / 2;
      const right =
        idx === rawPoints.length - 1
          ? pad.left + RATING_PLOT_W
          : (p.x + rawPoints[idx + 1].x) / 2;
      sliceX = left;
      sliceW = right - left;
    }

    const showXAxisLabel =
      rawPoints.length <= 8 ||
      idx === 0 ||
      idx === rawPoints.length - 1 ||
      idx % labelStep === 0;

    return { ...p, sliceX, sliceW, showXAxisLabel };
  });

  const yTicks: { value: number; y: number }[] = [];
  for (let value = 0; value <= yMax; value += 400) {
    yTicks.push({ value, y: getY(value) });
  }

  const bands: ChartBandRect[] = [];
  for (const band of RATING_TIERS) {
    const topVal = Math.min(band.max, yMax);
    const botVal = Math.max(band.min, yMin);
    if (topVal <= botVal) continue;
    const yTop = getY(topVal);
    const height = getY(botVal) - yTop;
    bands.push({
      name: band.name,
      color: band.color,
      bg: band.bg,
      yTop,
      height,
      showLabel: height >= 28,
    });
  }

  return {
    yMin,
    yMax,
    yTicks,
    bands,
    points,
    polylineStr: points.map((p) => `${p.x},${p.y}`).join(' '),
    highestY: getY(maxRating),
    highestTier: getTierByRating(maxRating),
  };
}