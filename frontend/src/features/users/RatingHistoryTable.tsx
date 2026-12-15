import { Link } from 'react-router-dom';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import Panel from '../../components/Panel';
import { getTierByRating } from '../../constants/rating';
import { ROUTES } from '../../constants/routes';
import { COLORS, INLINE_LINK_SX } from '../../constants/tokens';
import type { RatingHistoryItem } from '../../types/discoder';
import { formatDateYmd } from '../../utils/format';

interface RatingHistoryTableProps {
  historyDesc: RatingHistoryItem[];
}

export default function RatingHistoryTable({ historyDesc }: RatingHistoryTableProps) {
  return (
    <Panel
      title="コンテスト参加履歴"
      action={
        <Typography variant="caption" sx={{ fontFamily: 'monospace', color: COLORS.textSecondary }}>
          {historyDesc.length} 件
        </Typography>
      }
    >
      {historyDesc.length === 0 ? (
        <Typography variant="body2" sx={{ px: 2, py: 2.5, color: COLORS.textSecondary }}>
          参加済みのコンテスト履歴はありません。
        </Typography>
      ) : (
        <TableContainer sx={{ overflowX: 'auto' }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.78rem' } }}>
                <TableCell sx={{ width: 105 }}>日付</TableCell>
                <TableCell>コンテスト</TableCell>
                <TableCell align="right" sx={{ width: 76 }}>順位</TableCell>
                <TableCell align="right" sx={{ width: 68 }}>得点</TableCell>
                <TableCell align="right" sx={{ width: 88 }}>Performance</TableCell>
                <TableCell align="right" sx={{ width: 80 }}>Rating</TableCell>
                <TableCell align="right" sx={{ width: 64 }}>差分</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {historyDesc.map((h) => (
                <TableRow key={h.contest_id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                  <TableCell sx={{ whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: '0.8rem', color: COLORS.textSecondary }}>
                    {formatDateYmd(h.rated_at)}
                  </TableCell>
                  <TableCell>
                    <Typography
                      component={Link}
                      to={ROUTES.contestRanking(h.contest_id)}
                      variant="body2"
                      sx={{ ...INLINE_LINK_SX, fontWeight: 500 }}
                    >
                      {h.contest_title}
                    </Typography>
                  </TableCell>
                  <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textPrimary }}>
                    {h.rank} / {h.participants_count}
                  </TableCell>
                  <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textPrimary }}>
                    {h.score}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      color: getTierByRating(h.performance).color,
                    }}
                  >
                    {h.performance}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      color: getTierByRating(h.new_rating).color,
                    }}
                  >
                    {h.new_rating}
                  </TableCell>
                  <TableCell
                    align="right"
                    sx={{
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      fontSize: '0.82rem',
                      color:
                        h.diff > 0
                          ? COLORS.success
                          : h.diff < 0
                            ? COLORS.danger
                            : COLORS.textSecondary,
                    }}
                  >
                    {h.diff > 0 ? `+${h.diff}` : h.diff}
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