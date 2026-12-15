import { describe, expect, it } from 'vitest';
import { getNextTierInfo, getTierByRating } from './rating';

describe('rating constants', () => {
  it('境界値ごとに正しいレート帯を返す', () => {
    expect(getTierByRating(-100).name).toBe('Gray');
    expect(getTierByRating(0).name).toBe('Gray');
    expect(getTierByRating(399).name).toBe('Gray');
    expect(getTierByRating(400).name).toBe('Brown');
    expect(getTierByRating(1599).name).toBe('Cyan');
    expect(getTierByRating(1600).name).toBe('Blue');
    expect(getTierByRating(2800).name).toBe('Red');
    expect(getTierByRating(4500).name).toBe('Red');
  });

  it('次の色までの残りレートと進捗率を算出する', () => {
    const info = getNextTierInfo(500);
    expect(info).toEqual({
      nextName: 'Green',
      nextColor: '#008000',
      nextMin: 800,
      remaining: 300,
      progress: 25,
    });
  });

  it('最高ランク (Red) では nextTier が null になる', () => {
    expect(getNextTierInfo(2800)).toBeNull();
    expect(getNextTierInfo(3500)).toBeNull();
  });
});