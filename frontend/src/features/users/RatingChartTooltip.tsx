import { Box, Paper, Typography } from '@mui/material';
import { getTierByRating } from '../../constants/rating';
import { COLORS } from '../../constants/tokens';
import { formatDateYmd } from '../../utils/format';
import { RATING_CHART_DIMENSIONS, type ChartPoint } from './chartGeometry';

interface RatingChartTooltipProps {
  point: ChartPoint;
}

export default function RatingChartTooltip({ point }: RatingChartTooltipProps) {
  const isRightHalf = point.x > RATING_CHART_DIMENSIONS.width * 0.55;

  return (
    <Paper
      variant="outlined"
      sx={{
        position: 'absolute',
        top: 12,
        left: isRightHalf ? 16 : undefined,
        right: !isRightHalf ? 16 : undefined,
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
        {formatDateYmd(point.item.rated_at)} / {point.item.contest_id}
      </Typography>
      <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 1 }}>
        {point.item.contest_title}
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
            <span style={{ color: point.tier.color, fontSize: '0.88rem' }}>
              {point.item.new_rating}
            </span>{' '}
            <span style={{ color: point.item.diff >= 0 ? COLORS.success : COLORS.danger }}>
              ({point.item.diff >= 0 ? '+' : ''}
              {point.item.diff})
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
              color: getTierByRating(point.item.performance).color,
            }}
          >
            {point.item.performance}
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
          <Typography variant="caption" sx={{ color: COLORS.textSecondary }}>
            順位 / 得点
          </Typography>
          <Typography variant="caption" sx={{ fontFamily: 'monospace', color: COLORS.textPrimary }}>
            {point.item.rank} / {point.item.participants_count} ({point.item.score}点)
          </Typography>
        </Box>
      </Box>
    </Paper>
  );
}