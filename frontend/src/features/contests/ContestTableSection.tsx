import { Link } from 'react-router-dom';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Divider,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { ROUTES } from '../../constants/routes';
import { COLORS } from '../../constants/tokens';
import type { ContestSummary } from '../../types/discoder';
import { formatDateTimeJpWithWeekday, formatDurationJp } from '../../utils/format';

interface ContestTableSectionProps {
  title: string;
  accentColor: string;
  chipLabel: string;
  chipColor: 'error' | 'info' | 'default';
  contests: ContestSummary[];
  emptyMessage: string;
}

export default function ContestTableSection({
  title,
  accentColor,
  chipLabel,
  chipColor,
  contests,
  emptyMessage,
}: ContestTableSectionProps) {
  return (
    <Card elevation={2} sx={{ mb: 4, borderTop: `4px solid ${accentColor}` }}>
      <CardContent sx={{ p: 3 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }}>
            {title}
          </Typography>
          <Chip label={`${contests.length} 件`} size="small" variant="outlined" />
        </Box>
        <Divider sx={{ mb: 2 }} />

        {contests.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
            {emptyMessage}
          </Typography>
        ) : (
          <TableContainer component={Paper} variant="outlined">
            <Table size="medium">
              <TableHead sx={{ bgcolor: COLORS.bgTableHeadLegacy }}>
                <TableRow>
                  <TableCell sx={{ width: 100 }}>状態</TableCell>
                  <TableCell>開始時刻</TableCell>
                  <TableCell>コンテスト名</TableCell>
                  <TableCell align="right">時間</TableCell>
                  <TableCell align="right">問題数</TableCell>
                  <TableCell align="center" sx={{ width: 130 }}>操作</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {contests.map((contest) => (
                  <TableRow key={contest.id} hover>
                    <TableCell>
                      <Chip label={chipLabel} color={chipColor} size="small" />
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>
                      {formatDateTimeJpWithWeekday(contest.start_time)}
                    </TableCell>
                    <TableCell>
                      <Typography
                        component={Link}
                        to={ROUTES.contestDetail(contest.id)}
                        variant="subtitle2"
                        color="primary"
                        sx={{ fontWeight: 'bold', textDecoration: 'none', color: 'inherit' }}
                      >
                        {contest.title}
                      </Typography>
                      <Typography
                        variant="caption"
                        color="text.secondary"
                        sx={{ display: 'block', fontFamily: 'monospace' }}
                      >
                        {' ID:'}
                        {contest.id}
                      </Typography>
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {formatDurationJp(contest.start_time, contest.end_time)}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {contest.problems ? `${contest.problems.length} 問` : '-'}
                    </TableCell>
                    <TableCell align="center">
                      <Button
                        component={Link}
                        to={ROUTES.contestDetail(contest.id)}
                        variant="contained"
                        color="secondary"
                        size="small"
                      >
                        開く
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </CardContent>
    </Card>
  );
}