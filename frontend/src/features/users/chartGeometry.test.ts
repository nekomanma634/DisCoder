import { describe, expect, it } from 'vitest';
import type { RatingHistoryItem } from '../../types/discoder';
import {
  computeRatingChartGeometry,
  RATING_CHART_DIMENSIONS,
  RATING_PLOT_W,
} from './chartGeometry';

function createHistory(index: number, rating: number): RatingHistoryItem {
  return {
    contest_id: `c${index}`,
    contest_title: `Contest ${index}`,
    rank: 1,
    participants_count: 10,
    score: 500,
    performance: rating,
    old_rating: Math.max(0, rating - 50),
    new_rating: rating,
    diff: 50,
    rated_at: `2026-01-${String(index + 1).padStart(2, '0')}T00:00:00Z`,
  };
}

describe('users/chartGeometry', () => {
  it('単一データ点のときはプロット領域中央に配置し、ホバー領域が全幅になる', () => {
    const geo = computeRatingChartGeometry([createHistory(0, 600)], 600);

    expect(geo.yMax).toBe(1200);
    expect(geo.points).toHaveLength(1);
    expect(geo.points[0].x).toBe(RATING_CHART_DIMENSIONS.pad.left + RATING_PLOT_W / 2);
    expect(geo.points[0].sliceX).toBe(RATING_CHART_DIMENSIONS.pad.left);
    expect(geo.points[0].sliceW).toBe(RATING_PLOT_W);
    expect(geo.points[0].tier.name).toBe('Brown');
  });

  it('高レート時には yMax が 400 刻みで自動拡張される', () => {
    const geo = computeRatingChartGeometry([createHistory(0, 1400), createHistory(1, 2100)], 2100);

    // peak 2100 -> ceil((2100 + 250) / 400) * 400 = 2400
    expect(geo.yMax).toBe(2400);
    expect(geo.yTicks.map((t) => t.value)).toEqual([0, 400, 800, 1200, 1600, 2000, 2400]);
    expect(geo.highestTier.name).toBe('Yellow');
  });

  it('データ点が 9 件以上のときは X 軸ラベルが間引かれ、先頭と末尾は常に表示される', () => {
    const many = Array.from({ length: 12 }, (_, i) => createHistory(i, 500 + i * 50));
    const geo = computeRatingChartGeometry(many, 1050);

    expect(geo.points[0].showXAxisLabel).toBe(true);
    expect(geo.points[geo.points.length - 1].showXAxisLabel).toBe(true);
    const shownCount = geo.points.filter((p) => p.showXAxisLabel).length;
    expect(shownCount).toBeLessThan(12);
  });
});