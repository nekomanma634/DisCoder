import { useMemo, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { COLORS } from '../../constants/tokens';
import type { RatingHistoryItem } from '../../types/discoder';
import { formatDateYmd } from '../../utils/format';
import {
  computeRatingChartGeometry,
  RATING_CHART_DIMENSIONS,
  RATING_PLOT_H,
  RATING_PLOT_W,
} from './chartGeometry';
import RatingChartTooltip from './RatingChartTooltip';

interface RatingChartProps {
  history: RatingHistoryItem[];
  maxRating: number;
}

export default function RatingChart({ history, maxRating }: RatingChartProps) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const geometry = useMemo(
    () => (history.length > 0 ? computeRatingChartGeometry(history, maxRating) : null),
    [history, maxRating]
  );

  if (!geometry) {
    return (
      <Typography variant="body2" sx={{ py: 5, textAlign: 'center', color: COLORS.textSecondary }}>
        レーティング対象のコンテスト履歴はまだありません。
      </Typography>
    );
  }

  const { width, height, pad } = RATING_CHART_DIMENSIONS;
  const activePoint = hoveredIdx !== null ? geometry.points[hoveredIdx] ?? null : null;

  return (
    <Box sx={{ position: 'relative', width: '100%' }}>
      <Box sx={{ width: '100%', overflowX: 'auto' }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', minWidth: 480, height: 'auto', display: 'block', userSelect: 'none' }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <clipPath id="rating-plot-clip">
              <rect x={pad.left} y={pad.top} width={RATING_PLOT_W} height={RATING_PLOT_H} rx={4} ry={4} />
            </clipPath>
          </defs>

          <g clipPath="url(#rating-plot-clip)">
            {geometry.bands.map((band) => (
              <g key={band.name}>
                <rect
                  x={pad.left}
                  y={band.yTop}
                  width={RATING_PLOT_W}
                  height={band.height}
                  fill={band.bg}
                />
                {band.showLabel && (
                  <text
                    x={pad.left + RATING_PLOT_W - 10}
                    y={band.yTop + band.height / 2 + 4}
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
            ))}

            {geometry.yTicks.map(({ value, y }) => (
              <line
                key={`grid-${value}`}
                x1={pad.left}
                y1={y}
                x2={pad.left + RATING_PLOT_W}
                y2={y}
                stroke={COLORS.bgSurface}
                strokeOpacity={0.85}
                strokeWidth={1}
              />
            ))}

            {maxRating > 0 && (
              <line
                x1={pad.left}
                y1={geometry.highestY}
                x2={pad.left + RATING_PLOT_W}
                y2={geometry.highestY}
                stroke={geometry.highestTier.color}
                strokeOpacity={0.55}
                strokeWidth={1.25}
                strokeDasharray="5 4"
              />
            )}

            {activePoint && (
              <line
                x1={activePoint.x}
                y1={pad.top}
                x2={activePoint.x}
                y2={pad.top + RATING_PLOT_H}
                stroke={COLORS.textPrimary}
                strokeOpacity={0.25}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}

            {geometry.points.length > 1 && (
              <polyline
                fill="none"
                stroke={COLORS.textPrimary}
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={geometry.polylineStr}
              />
            )}
          </g>

          <rect
            x={pad.left}
            y={pad.top}
            width={RATING_PLOT_W}
            height={RATING_PLOT_H}
            rx={4}
            ry={4}
            fill="none"
            stroke={COLORS.border}
            strokeWidth={1}
          />

          {geometry.yTicks.map(({ value, y }) => (
            <text
              key={`ytick-${value}`}
              x={pad.left - 8}
              y={y + 4}
              textAnchor="end"
              fontSize="11"
              fill={COLORS.textSecondary}
              fontFamily="monospace"
            >
              {value}
            </text>
          ))}

          {maxRating > 0 && (
            <g transform={`translate(${pad.left + RATING_PLOT_W + 6}, ${geometry.highestY})`}>
              <rect x={0} y={-9} width={52} height={18} rx={3} fill={geometry.highestTier.color} />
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

          {geometry.points.map((p, idx) => {
            const isHovered = hoveredIdx === idx;
            const isLatest = idx === geometry.points.length - 1;

            return (
              <g key={`${p.item.contest_id}-${idx}`}>
                <rect
                  x={p.sliceX}
                  y={pad.top}
                  width={p.sliceW}
                  height={RATING_PLOT_H}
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

                {p.showXAxisLabel && (
                  <g>
                    <text
                      x={p.x}
                      y={pad.top + RATING_PLOT_H + 18}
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
                      y={pad.top + RATING_PLOT_H + 32}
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

      {activePoint && <RatingChartTooltip point={activePoint} />}
    </Box>
  );
}