import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Container,
  Card,
  CardContent,
  Typography,
  Box,
  CircularProgress,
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

interface ProblemMeta {
  id: string;
  title: string;
  score: number;
  time_limit: number;
  memory_limit: number;
}

interface ContestSummary {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  problems?: ProblemMeta[];
}

type ContestPhase = 'active' | 'upcoming' | 'ended';

function getPhase(startIso: string, endIso: string, now: number): ContestPhase {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (isNaN(start) || isNaN(end)) return 'upcoming';
  if (now < start) return 'upcoming';
  if (now <= end) return 'active';
  return 'ended';
}

function formatDateTime(iso: string): string {
  if (!iso) return '未設定';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDuration(startIso: string, endIso: string): string {
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (isNaN(start) || isNaN(end) || end <= start) return '-';

  const totalMinutes = Math.round((end - start) / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes}分`;
  if (minutes === 0) return `${hours}時間`;
  return `${hours}時間${minutes}分`;
}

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
          <Typography variant="h6" fontWeight="bold">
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
                      {formatDateTime(contest.start_time)}
                    </TableCell>
                    <TableCell>
                      <Typography
                        component={Link}
                        to={`/contests/${contest.id}`}
                        variant="subtitle2"
                        fontWeight="bold"
                        color="primary"
                        sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                      >
                        {contest.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" display="block" sx={{ fontFamily: 'monospace' }}>
                        {" ID:"}{contest.id}
                      </Typography>
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {formatDuration(contest.start_time, contest.end_time)}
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

export default function ContestList() {
  const [contests, setContests] = useState<ContestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');

  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL;
    fetch(`${baseUrl}contests/index.json`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('index.json not found');
        }
        return res.json();
      })
      .then((data: ContestSummary[]) => {
        setContests(Array.isArray(data) ? data : []);
      })
      .catch(() => {
        setContests([]);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const { active, upcoming, ended } = useMemo(() => {
    const now = Date.now();
    const keyword = query.trim().toLowerCase();

    const filtered = keyword
      ? contests.filter(
          (c) =>
            c.title.toLowerCase().includes(keyword) ||
            c.id.toLowerCase().includes(keyword)
        )
      : contests;

    const groups: Record<ContestPhase, ContestSummary[]> = {
      active: [],
      upcoming: [],
      ended: [],
    };

    for (const c of filtered) {
      groups[getPhase(c.start_time, c.end_time, now)].push(c);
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
  }, [contests, query]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress />
      </Box>
    );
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
        <Typography variant="h4" fontWeight="bold">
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