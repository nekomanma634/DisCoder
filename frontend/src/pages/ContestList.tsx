import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Container,
  Card,
  CardContent,
  Typography,
  Box,
  Button,
  Divider,
  Chip,
  TextField,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import LoadingSpinner from '../components/LoadingSpinner';
import type { ContestPhase, ContestSummary } from '../types/discoder';
import { fetchPublicJsonOrDefault } from '../utils/fetch';
import {
  formatDateTimeJpWithWeekday,
  formatDurationJp,
  getContestPhase,
} from '../utils/format';

interface ContestTableSectionProps {
  title: string;
  accentColor: string;
  chipLabel: string;
  chipColor: 'error' | 'info' | 'default';
  contests: ContestSummary[];
  emptyMessage: string;
}

function ContestTableSection({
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
              <TableHead sx={{ bgcolor: '#f8f9fa' }}>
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
                        to={`/contests/${contest.id}`}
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
                        to={`/contests/${contest.id}`}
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

function groupAndSortContests(
  contests: ContestSummary[],
  query: string
): Record<ContestPhase, ContestSummary[]> {
  const now = Date.now();
  const keyword = query.trim().toLowerCase();

  const filtered = keyword
    ? contests.filter(
        (c) => c.title.toLowerCase().includes(keyword) || c.id.toLowerCase().includes(keyword)
      )
    : contests;

  const groups: Record<ContestPhase, ContestSummary[]> = {
    active: [],
    upcoming: [],
    ended: [],
  };

  for (const c of filtered) {
    groups[getContestPhase(c.start_time, c.end_time, now)].push(c);
  }

  // 開催中・予定は開始時刻の昇順（近い順）、終了済みは降順（新しい順）
  const byStartAsc = (a: ContestSummary, b: ContestSummary) =>
    new Date(a.start_time).getTime() - new Date(b.start_time).getTime();
  const byStartDesc = (a: ContestSummary, b: ContestSummary) =>
    new Date(b.start_time).getTime() - new Date(a.start_time).getTime();

  groups.active.sort(byStartAsc);
  groups.upcoming.sort(byStartAsc);
  groups.ended.sort(byStartDesc);

  return groups;
}

export default function ContestList() {
  const [contests, setContests] = useState<ContestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    fetchPublicJsonOrDefault<ContestSummary[]>('contests/index.json', [])
      .then((data) => setContests(Array.isArray(data) ? data : []))
      .finally(() => setLoading(false));
  }, []);

  const { active, upcoming, ended } = useMemo(
    () => groupAndSortContests(contests, query),
    [contests, query]
  );

  if (loading) {
    return <LoadingSpinner mt={10} />;
  }

  return (
    <Container maxWidth="lg">
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          mb: 3,
        }}
      >
        <Typography variant="h4" sx={{ fontWeight: 'bold' }}>
          コンテスト一覧
        </Typography>

        <TextField
          size="small"
          placeholder="コンテスト名 / ID で検索"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          sx={{ minWidth: 260, bgcolor: 'background.paper' }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" color="action" />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>

      {active.length > 0 && (
        <ContestTableSection
          title="🔴 開催中のコンテスト"
          accentColor="#E74C3C"
          chipLabel="開催中"
          chipColor="error"
          contests={active}
          emptyMessage="現在開催中のコンテストはありません。"
        />
      )}

      <ContestTableSection
        title="予定されているコンテスト"
        accentColor="#3498DB"
        chipLabel="開催予定"
        chipColor="info"
        contests={upcoming}
        emptyMessage="予定されているコンテストはありません。"
      />

      <ContestTableSection
        title="終了したコンテスト"
        accentColor="#95A5A6"
        chipLabel="終了"
        chipColor="default"
        contests={ended}
        emptyMessage="終了したコンテストはまだありません。"
      />
    </Container>
  );
}