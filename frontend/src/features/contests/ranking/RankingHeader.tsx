import { Box, Button, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';
import SearchField from '../../../components/SearchField';
import { ACTION_BUTTON_SX, COLORS } from '../../../constants/tokens';
import type { ContestPhase } from '../../../types/discoder';
import { formatDateTimeYmdHms } from '../../../utils/format';
import { getScoreModeLabel, PHASE_BADGE_CONFIG } from '../logic';

interface RankingHeaderProps {
  selectedId: string;
  metaTitle?: string;
  phase: ContestPhase;
  isHeuristic: boolean;
  scoreMode?: string;
  updatedAt?: string;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  loading: boolean;
  onRefresh: () => void;
}

export default function RankingHeader({
  selectedId,
  metaTitle,
  phase,
  isHeuristic,
  scoreMode,
  updatedAt,
  searchQuery,
  onSearchChange,
  loading,
  onRefresh,
}: RankingHeaderProps) {
  const phaseBadge = PHASE_BADGE_CONFIG[phase];

  return (
    <Box
      sx={{
        px: 2.5,
        py: 1.75,
        bgcolor: COLORS.bgSubtle,
        borderBottom: `1px solid ${COLORS.border}`,
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 2,
      }}
    >
      <Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
          <Typography variant="h6" sx={{ fontWeight: 700, color: COLORS.textPrimary }}>
            {metaTitle ? `${metaTitle} 順位表` : `順位表 (${selectedId})`}
          </Typography>
          <Box
            component="span"
            sx={{
              px: 0.9,
              py: 0.15,
              borderRadius: 0.75,
              border: '1px solid',
              borderColor: phaseBadge.borderColor,
              color: phaseBadge.color,
              bgcolor: COLORS.bgSurface,
              fontSize: '0.72rem',
              fontWeight: 600,
            }}
          >
            {phaseBadge.label}
          </Box>
          {isHeuristic && (
            <Box
              component="span"
              sx={{
                px: 0.9,
                py: 0.15,
                borderRadius: 0.75,
                border: `1px solid ${COLORS.heuristic}`,
                color: COLORS.heuristic,
                bgcolor: COLORS.heuristicBg,
                fontSize: '0.72rem',
                fontWeight: 600,
              }}
            >
              Heuristic{scoreMode ? ` / ${getScoreModeLabel(scoreMode)}` : ''}
            </Box>
          )}
        </Box>
        <Typography variant="caption" sx={{ color: COLORS.textSecondary, fontFamily: 'monospace' }}>
          ID: {selectedId}
          {updatedAt && ` / 更新: ${formatDateTimeYmdHms(updatedAt)}`}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
        <SearchField
          value={searchQuery}
          onChange={onSearchChange}
          placeholder="ユーザー名検索"
          compactIcon
          iconColor={COLORS.textSecondary}
          sx={{ bgcolor: COLORS.bgSurface, '& input': { fontSize: '0.84rem', py: 0.75 } }}
        />
        <Button
          variant="outlined"
          size="small"
          startIcon={<RefreshIcon sx={{ fontSize: 16 }} />}
          onClick={onRefresh}
          disabled={loading}
          sx={ACTION_BUTTON_SX}
        >
          更新
        </Button>
      </Box>
    </Box>
  );
}