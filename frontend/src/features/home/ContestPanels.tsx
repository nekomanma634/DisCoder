import { Link } from 'react-router-dom';
import {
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
import { COLORS, INLINE_LINK_SX, SUBTLE_LINK_SX } from '../../constants/tokens';
import type { ContestSummary } from '../../types/discoder';
import { formatDateTimeYmdHm, formatDurationHm, getContestPhase } from '../../utils/format';

interface ContestPanelProps {
  contests: ContestSummary[];
  loading: boolean;
}

export function ActiveContestsPanel({ contests, loading }: ContestPanelProps) {
  return (
    <Panel
      title="開催中・予定のコンテスト"
      action={
        <Typography component={Link} to={ROUTES.contests} variant="caption" sx={INLINE_LINK_SX}>
          一覧を見る
        </Typography>
      }
    >
      {loading ? (
        <LoadingSpinner size={22} py={3} />
      ) : contests.length === 0 ? (
        <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
          現在予定されているコンテストはありません。
        </Typography>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.78rem' } }}>
                <TableCell sx={{ width: 145 }}>開始日時</TableCell>
                <TableCell>コンテスト名</TableCell>
                <TableCell align="right" sx={{ width: 70 }}>時間</TableCell>
                <TableCell align="right" sx={{ width: 80 }}>順位表</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {contests.map((c) => {
                const phase = getContestPhase(c.start_time, c.end_time);
                return (
                  <TableRow key={c.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                    <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'nowrap', color: COLORS.textSecondary }}>
                      {formatDateTimeYmdHm(c.start_time)}
                    </TableCell>
                    <TableCell>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box
                          component="span"
                          sx={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            flexShrink: 0,
                            bgcolor: phase === 'active' ? COLORS.danger : COLORS.link,
                          }}
                        />
                        <Typography
                          component={Link}
                          to={ROUTES.contestDetail(c.id)}
                          variant="body2"
                          sx={{ ...INLINE_LINK_SX, fontWeight: 600 }}
                        >
                          {c.title}
                        </Typography>
                      </Box>
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textSecondary }}>
                      {formatDurationHm(c.start_time, c.end_time)}
                    </TableCell>
                    <TableCell align="right">
                      <Typography
                        component={Link}
                        to={ROUTES.contestRanking(c.id)}
                        variant="caption"
                        sx={SUBTLE_LINK_SX}
                      >
                        順位表
                      </Typography>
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

export function EndedContestsPanel({ contests, loading }: ContestPanelProps) {
  return (
    <Panel
      title="終了したコンテスト"
      action={
        <Typography component={Link} to={ROUTES.contests} variant="caption" sx={INLINE_LINK_SX}>
          すべて見る
        </Typography>
      }
    >
      {loading ? (
        <LoadingSpinner size={22} py={3} />
      ) : contests.length === 0 ? (
        <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
          終了したコンテストはまだありません。
        </Typography>
      ) : (
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.78rem' } }}>
                <TableCell sx={{ width: 145 }}>開始日時</TableCell>
                <TableCell>コンテスト名</TableCell>
                <TableCell align="right" sx={{ width: 70 }}>問題数</TableCell>
                <TableCell align="right" sx={{ width: 80 }}>順位表</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {contests.map((c) => (
                <TableRow key={c.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                  <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'nowrap', color: COLORS.textSecondary }}>
                    {formatDateTimeYmdHm(c.start_time)}
                  </TableCell>
                  <TableCell>
                    <Typography
                      component={Link}
                      to={ROUTES.contestDetail(c.id)}
                      variant="body2"
                      sx={{ ...INLINE_LINK_SX, fontWeight: 500 }}
                    >
                      {c.title}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textSecondary }}>
                    {c.problems ? c.problems.length : '-'}
                  </TableCell>
                  <TableCell align="right">
                    <Typography
                      component={Link}
                      to={ROUTES.contestRanking(c.id)}
                      variant="caption"
                      sx={SUBTLE_LINK_SX}
                    >
                      順位表
                    </Typography>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}
    </Panel>
  );
}