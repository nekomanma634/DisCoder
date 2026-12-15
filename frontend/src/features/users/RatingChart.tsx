import { useState } from 'react';
import { Box, Paper, Typography } from '@mui/material';
import { getTierByRating, RATING_TIERS } from '../../constants/rating';
import { COLORS } from '../../constants/tokens';
import type { RatingHistoryItem } from '../../types/discoder';
import { formatDateYmd } from '../../utils/format';

interface RatingChartProps {
  history: RatingHistoryItem[];
  maxRating: number;
}

const CHART_WIDTH = 820;
const CHART_HEIGHT = 420;
const CHART_PAD = { top: 20, right: 64, bottom: 44, left: 48 };
const PLOT_W = CHART_WIDTH - CHART_PAD.left - CHART_PAD.right;
const PLOT_H = CHART_HEIGHT - CHART_PAD.top - CHART_PAD.bottom;

export default function RatingChart({ history, maxRating }: RatingChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (history.length === 0) {
    return (
      <Typography variant="body2" sx={{ py: 5, textAlign: 'center', color: COLORS.textSecondary }}>
        レーティング対象のコンテスト履歴はまだありません。
      </Typography>
    );
  }

  const peakRating = Math.max(...history.map((h) => h.new_rating), maxRating, 400);
  const yMax = Math.max(1200, Math.ceil((peakRating + 250) / 400) * 400);
  const yMin = 0;

  const getX = (idx: number) => {
    if (history.length === 1) return CHART_PAD.left + PLOT_W / 2;
    const innerPad = Math.min(44, PLOT_W * 0.07);
    return CHART_PAD.left + innerPad + (idx / (history.length - 1)) * (PLOT_W - innerPad * 2);
  };

  const getY = (val: number) =>
    CHART_PAD.top + PLOT_H - ((val - yMin) / (yMax - yMin)) * PLOT_H;

  const points = history.map((h, idx) => ({
    x: getX(idx),
    y: getY(h.new_rating),
    tier: getTierByRating(h.new_rating),
    item: h,
  }));

  const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');
  const yTicks: number[] = [];
  for (let v = 0; v <= yMax; v += 400) {
    yTicks.push(v);
  }

  const highestY = getY(maxRating);
  const highestTier = getTierByRating(maxRating);
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  const getSliceBounds = (idx: number) => {
    if (points.length === 1) return { x: CHART_PAD.left, w: PLOT_W };
    const left = idx === 0 ? CHART_PAD.left : (points[idx - 1].x + points[idx].x) / 2;
    const right =
      idx === points.length - 1
        ? CHART_PAD.left + PLOT_W
        : (points[idx].x + points[idx + 1].x) / 2;
    return { x: left, w: right - left };
  };

  return (
    <Box sx={{ position: 'relative', width: '100%' }}>
      <Box sx={{ width: '100%', overflowX: 'auto' }}>
        <svg
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          style={{ width: '100%', minWidth: 480, height: 'auto', display: 'block', userSelect: 'none' }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <clipPath id="rating-plot-clip">
              <rect x={CHART_PAD.left} y={CHART_PAD.top} width={PLOT_W} height={PLOT_H} rx={4} ry={4} />
            </clipPath>
          </defs>

          {/* 色帯背景 */}
          <g clipPath="url(#rating-plot-clip)">
            {RATING_TIERS.map((band) => {
              const topVal = Math.min(band.max, yMax);
              const botVal = Math.max(band.min, yMin);
              if (topVal <= botVal) return null;
              const yTop = getY(topVal);
              const yBot = getY(botVal);
              const bandHeight = yBot - yTop;
              return (
                <g key={band.name}>
                  <rect x={CHART_PAD.left} y={yTop} width={PLOT_W} height={bandHeight} fill={band.bg} />
                  {bandHeight >= 28 && (
                    <text
                      x={CHART_PAD.left + PLOT_W - 10}
                      y={yTop + bandHeight / 2 + 4}
                      textAnchor="end"
                      fontSize="11"
                      fontWeight="600"
                      fill={band.color}
                      fillOpacity={0.5}
                      fontFamily="sans-serif"
                    >
                      {band.name}
                    </text>
                  )}
                </g>
              );
            })}

            {/* 水平グリッド */}
            {yTicks.map((v) => {
              const y = getY(v);
              return (
                <line
                  key={`grid-${v}`}
                  x1={CHART_PAD.left}
                  y1={y}
                  x2={CHART_PAD.left + PLOT_W}
                  y2={y}
                  stroke={COLORS.bgSurface}
                  strokeOpacity={0.85}
                  strokeWidth={1}
                />
              );
            })}

            {/* 最高レート (MAX) の破線 */}
            {maxRating > 0 && (
              <line
                x1={CHART_PAD.left}
                y1={highestY}
                x2={CHART_PAD.left + PLOT_W}
                y2={highestY}
                stroke={highestTier.color}
                strokeOpacity={0.55}
                strokeWidth={1.25}
                strokeDasharray="5 4"
              />
            )}

            {/* ホバー時の垂直ガイドライン */}
            {activePoint && (
              <line
                x1={activePoint.x}
                y1={CHART_PAD.top}
                x2={activePoint.x}
                y2={CHART_PAD.top + PLOT_H}
                stroke={COLORS.textPrimary}
                strokeOpacity={0.25}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}

            {/* 折れ線本体 */}
            {points.length > 1 && (
              <polyline
                fill="none"
                stroke={COLORS.textPrimary}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylineStr}
              />
            )}
          </g>

          {/* プロット外枠 */}
          <rect
            x={CHART_PAD.left}
            y={CHART_PAD.top}
            width={PLOT_W}
            height={PLOT_H}
            rx={4}
            ry={4}
            fill="none"
            stroke={COLORS.border}
            strokeWidth={1}
          />

          {/* Y軸ラベル */}
          {yTicks.map((v) => {
            const y = getY(v);
            return (
              <text
                key={`ytick-${v}`}
                x={CHART_PAD.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill={COLORS.textSecondary}
                fontFamily="monospace"
              >
                {v}
              </text>
            );
          })}

          {/* 右端の MAX 表示 */}
          {maxRating > 0 && (
            <g transform={`translate(${CHART_PAD.left + PLOT_W + 6}, ${highestY})`}>
              <rect x={0} y={-9} width={52} height={18} rx={3} fill={highestTier.color} />
              <text
                x={26}
                y={3.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill={COLORS.bgSurface}
                fontFamily="monospace"
              >
                MAX {maxRating}
              </text>
            </g>
          )}

          {/* 各データ点とX軸ラベル */}
          {points.map((p, idx) => {
            const isHovered = hoveredIdx === idx;
            const isLatest = idx === points.length - 1;
            const slice = getSliceBounds(idx);

            return (
              <g key={`${p.item.contest_id}-${idx}`}>
                <rect
                  x={slice.x}
                  y={CHART_PAD.top}
                  width={slice.w}
                  height={PLOT_H}
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                />

                {isHovered && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={10}
                    fill={p.tier.color}
                    fillOpacity={0.18}
                    style={{ pointerEvents: 'none' }}
                  />
                )}

                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 6 : 4.8}
                  fill={p.tier.color}
                  stroke={COLORS.bgSurface}
                  strokeWidth={1.8}
                  style={{ pointerEvents: 'none' }}
                />

                {/* 最新点の数値ラベル（ホバーしていないときのみ） */}
                {isLatest && !isHovered && (
                  <g transform={`translate(${p.x}, ${p.y - 14})`} style={{ pointerEvents: 'none' }}>
                    <rect
                      x={-22}
                      y={-16}
                      width={44}
                      height={18}
                      rx={3}
                      fill={COLORS.bgSurface}
                      stroke={p.tier.color}
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={-3.5}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill={p.tier.color}
                      fontFamily="monospace"
                    >
                      {p.item.new_rating}
                    </text>
                  </g>
                )}

                {(points.length <= 8 ||
                  idx === 0 ||
                  idx === points.length - 1 ||
                  idx % Math.ceil(points.length / 6) === 0) && (
                  <g>
                    <text
                      x={p.x}
                      y={CHART_PAD.top + PLOT_H + 18}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isHovered ? '700' : '400'}
                      fill={isHovered ? COLORS.textPrimary : COLORS.textSecondary}
                      fontFamily="monospace"
                    >
                      {p.item.contest_id}
                    </text>
                    <text
                      x={p.x}
                      y={CHART_PAD.top + PLOT_H + 32}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill={COLORS.textMuted}
                      fontFamily="monospace"
                    >
                      {formatDateYmd(p.item.rated_at).slice(5)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </Box>

      {/* ホバーツールチップ（フラット白地・1px枠線） */}
      {activePoint && (
        <Paper
          variant="outlined"
          sx={{
            position: 'absolute',
            top: 12,
            left: activePoint.x > CHART_WIDTH * 0.55 ? 16 : undefined,
            right: activePoint.x <= CHART_WIDTH * 0.55 ? 16 : undefined,
            p: 1.5,
            minWidth: 210,
            borderRadius: 1.5,
            borderColor: COLORS.border,
            bgcolor: 'rgba(255, 255, 255, 0.96)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
            pointerEvents: 'none',
            zIndex: 10,
          }}
        >
          <Typography variant="caption" sx={{ fontFamily: 'monospace', color: COLORS.textSecondary, display: 'block' }}>
            {formatDateYmd(activePoint.item.rated_at)} / {activePoint.item.contest_id}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 1 }}>
            {activePoint.item.contest_title}
          </Typography>
          <Box
            sx={{
              borderTop: `1px solid ${COLORS.borderSubtle}`,
              pt: 0.75,
              display: 'flex',
              flexDirection: 'column',
              gap: 0.35,
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Typography variant="caption" sx={{ color: COLORS.textSecondary }}>
                Rating
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                <span style={{ color: activePoint.tier.color, fontSize: '0.88rem' }}>
                  {activePoint.item.new_rating}
                </span>{' '}
                <span style={{ color: activePoint.item.diff >= 0 ? COLORS.success : COLORS.danger }}>
                  ({activePoint.item.diff >= 0 ? '+' : ''}
                  {activePoint.item.diff})
                </span>
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="caption" sx={{ color: COLORS.textSecondary }}>
                Performance
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: getTierByRating(activePoint.item.performance).color,
                }}
              >
                {activePoint.item.performance}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="caption" sx={{ color: COLORS.textSecondary }}>
                順位 / 得点
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'monospace', color: COLORS.textPrimary }}>
                {activePoint.item.rank} / {activePoint.item.participants_count} ({activePoint.item.score}点)
              </Typography>
            </Box>
          </Box>
        </Paper>
      )}
    </Box>
  );
}