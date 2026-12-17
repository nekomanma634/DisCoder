import { Link } from 'react-router-dom';
import {
  Avatar,
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import LoadingSpinner from '../../components/LoadingSpinner';
import Panel from '../../components/Panel';
import { ROUTES } from '../../constants/routes';
import { COLORS, INLINE_LINK_SX } from '../../constants/tokens';
import type { UserSummary } from '../../types/discoder';
import { resolvePublicAssetUrl } from '../../utils/fetch';

interface TopRankingPanelProps {
  users: UserSummary[];
  loading: boolean;
}

export default function TopRankingPanel({ users, loading }: TopRankingPanelProps) {
  return (
    <Panel
      title="ランキング"
      action={
        <Typography component={Link} to={ROUTES.ranking} variant="caption" sx={INLINE_LINK_SX}>
          すべて見る
        </Typography>
      }
    >
      {loading ? (
        <LoadingSpinner size={22} py={3} />
      ) : users.length === 0 ? (
        <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
          データがありません。
        </Typography>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.75rem', py: 0.75 } }}>
                <TableCell align="center" sx={{ width: 38 }}>#</TableCell>
                <TableCell>ユーザー</TableCell>
                <TableCell align="right" sx={{ width: 68 }}>Rating</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.map((u, idx) => {
                const isRated = u.rated_matches > 0;
                return (
                  <TableRow key={u.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell align="center" sx={{ fontFamily: 'monospace', fontSize: '0.8rem', color: COLORS.textSecondary, py: 0.85 }}>
                      {idx + 1}
                    </TableCell>
                    <TableCell sx={{ py: 0.85 }}>
                      <Box
                        component={Link}
                        to={ROUTES.userProfile(u.id)}
                        sx={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 1,
                          textDecoration: 'none',
                          '&:hover span': { textDecoration: 'underline' },
                        }}
                      >
                        <Avatar
                          src={resolvePublicAssetUrl(u.avatar_url) || undefined}
                          alt={u.handle}
                          sx={{ width: 22, height: 22, fontSize: '0.7rem' }}
                        >
                          {u.handle.slice(0, 1).toUpperCase()}
                        </Avatar>
                        <Typography
                          component="span"
                          variant="body2"
                          noWrap
                          sx={{
                            fontWeight: 600,
                            color: isRated ? u.color_hex : COLORS.textPrimary,
                            maxWidth: 160,
                          }}
                        >
                          {u.handle}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell
                      align="right"
                      sx={{
                        fontFamily: 'monospace',
                        fontWeight: 700,
                        fontSize: '0.84rem',
                        color: isRated ? u.color_hex : COLORS.textMuted,
                        py: 0.85,
                      }}
                    >
                      {isRated ? u.rating : '-'}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Panel>
  );
}