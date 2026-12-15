import {
  Avatar,
  Box,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableRow,
  Typography,
} from '@mui/material';
import Panel from '../../components/Panel';
import RoleBadge from '../../components/RoleBadge';
import { getNextTierInfo, getTierByRating } from '../../constants/rating';
import { COLORS } from '../../constants/tokens';
import type { RatingHistoryItem, UserDetail } from '../../types/discoder';
import { formatDateYmd } from '../../utils/format';

interface ProfileSummaryCardProps {
  user: UserDetail;
  latestItem: RatingHistoryItem | null;
}

export default function ProfileSummaryCard({ user, latestItem }: ProfileSummaryCardProps) {
  const isRated = user.rated_matches > 0;
  const maxTier = getTierByRating(user.max_rating);
  const nextTier = isRated ? getNextTierInfo(user.rating) : null;

  return (
    <Panel>
      <Box sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
        <Avatar
          src={user.avatar_url || undefined}
          alt={user.display_name}
          sx={{
            width: 64,
            height: 64,
            border: `2px solid ${isRated ? user.color_hex : COLORS.border}`,
            fontSize: '1.5rem',
            flexShrink: 0,
          }}
        >
          {user.display_name.slice(0, 1).toUpperCase()}
        </Avatar>

        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
            <Typography
              variant="h6"
              noWrap
              sx={{
                fontWeight: 700,
                color: isRated ? user.color_hex : COLORS.textPrimary,
                lineHeight: 1.3,
              }}
            >
              {user.display_name}
            </Typography>
            <RoleBadge role={user.role} variant="tag" />
          </Box>
          <Typography variant="caption" sx={{ color: COLORS.textSecondary, display: 'block' }} noWrap>
            @{user.username}
          </Typography>
        </Box>
      </Box>

      <TableContainer sx={{ borderTop: `1px solid ${COLORS.border}` }}>
        <Table size="small">
          <TableBody
            sx={{
              '& td, & th': { py: 1.05, px: 2, borderColor: COLORS.borderSubtle, fontSize: '0.84rem' },
              '& tr:last-child td, & tr:last-child th': { borderBottom: 0 },
            }}
          >
            <TableRow>
              <TableCell component="th" sx={{ color: COLORS.textSecondary, width: '44%' }}>
                レーティング
              </TableCell>
              <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                {isRated ? (
                  <Box component="span" sx={{ display: 'inline-flex', alignItems: 'baseline', gap: 0.75 }}>
                    <span style={{ color: user.color_hex, fontSize: '1.05rem' }}>{user.rating}</span>
                    {latestItem && (
                      <span
                        style={{
                          fontSize: '0.75rem',
                          color: latestItem.diff >= 0 ? COLORS.success : COLORS.danger,
                        }}
                      >
                        ({latestItem.diff >= 0 ? '+' : ''}
                        {latestItem.diff})
                      </span>
                    )}
                  </Box>
                ) : (
                  <span style={{ color: COLORS.textMuted }}>Unrated</span>
                )}
              </TableCell>
            </TableRow>

            <TableRow>
              <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                最高レート
              </TableCell>
              <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                {isRated ? (
                  <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                    <span style={{ color: maxTier.color }}>{user.max_rating}</span>
                    <Typography variant="caption" sx={{ color: COLORS.textSecondary, fontFamily: 'sans-serif' }}>
                      ({maxTier.name})
                    </Typography>
                  </Box>
                ) : (
                  <span style={{ color: COLORS.textMuted }}>-</span>
                )}
              </TableCell>
            </TableRow>

            <TableRow>
              <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                ランク
              </TableCell>
              <TableCell align="right">
                <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                  <Box
                    sx={{
                      width: 9,
                      height: 9,
                      borderRadius: '50%',
                      bgcolor: user.color_hex || '#808080',
                    }}
                  />
                  <Typography
                    variant="body2"
                    sx={{
                      fontWeight: 600,
                      color: isRated ? user.color_hex : COLORS.textSecondary,
                      fontSize: '0.84rem',
                    }}
                  >
                    {user.color}
                  </Typography>
                </Box>
              </TableCell>
            </TableRow>

            <TableRow>
              <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                参加回数
              </TableCell>
              <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 600, color: COLORS.textPrimary }}>
                {user.rated_matches}
              </TableCell>
            </TableRow>

            <TableRow>
              <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                累計 AC
              </TableCell>
              <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700, color: COLORS.success }}>
                {user.total_ac}
              </TableCell>
            </TableRow>

            <TableRow>
              <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                登録日
              </TableCell>
              <TableCell align="right" sx={{ fontFamily: 'monospace', color: COLORS.textSecondary }}>
                {formatDateYmd(user.registered_at)}
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </TableContainer>

      {nextTier && (
        <Box sx={{ px: 2, py: 1.5, bgcolor: COLORS.bgSubtle, borderTop: `1px solid ${COLORS.border}` }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
            <Typography variant="caption" sx={{ color: COLORS.textSecondary }}>
              次の色:{' '}
              <span style={{ color: nextTier.nextColor, fontWeight: 700 }}>
                {nextTier.nextName} ({nextTier.nextMin})
              </span>
            </Typography>
            <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 600, color: COLORS.textPrimary }}>
              あと {nextTier.remaining}
            </Typography>
          </Box>
          <LinearProgress
            variant="determinate"
            value={nextTier.progress}
            sx={{
              height: 6,
              borderRadius: 1,
              bgcolor: '#d8dee4',
              '& .MuiLinearProgress-bar': {
                borderRadius: 1,
                bgcolor: user.color_hex,
              },
            }}
          />
        </Box>
      )}
    </Panel>
  );
}