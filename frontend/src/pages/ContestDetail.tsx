import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Alert,
  Container,
  Card,
  CardContent,
  Typography,
  Box,
  Button,
  Divider,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
} from '@mui/material';
import { discoderApi, type ContestDetailBundle } from '../api/discoderApi';
import LoadingSpinner from '../components/LoadingSpinner';
import MarkdownRenderer from '../components/MarkdownRenderer';
import { ROUTES } from '../constants/routes';
import { COLORS } from '../constants/tokens';
import { useAsyncData } from '../hooks/useAsyncData';

const INITIAL_DETAIL: ContestDetailBundle = { content: '', meta: null };
const MAX_TIMEOUT_MS = 2_147_483_647;

export default function ContestDetail() {
  const { contestId } = useParams();
  const safeContestId = contestId ?? '';
  const [now, setNow] = useState(() => Date.now());

  const { data, loading } = useAsyncData(
    (signal) => discoderApi.getContestDetail(safeContestId, signal),
    [safeContestId],
    { initialData: INITIAL_DETAIL, enabled: Boolean(contestId) }
  );

  const { content, meta } = data;
  const startMs = meta?.start_time ? new Date(meta.start_time).getTime() : NaN;
  const isBeforeStart = !Number.isNaN(startMs) && now < startMs;

  useEffect(() => {
    if (!isBeforeStart) return;
    const delay = Math.min(Math.max(startMs - Date.now(), 0) + 100, MAX_TIMEOUT_MS);
    const timer = window.setTimeout(() => setNow(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [isBeforeStart, startMs, now]);

  if (loading) {
    return <LoadingSpinner mt={10} />;
  }

  const problems = meta?.problems ?? [];

  return (
    <Container maxWidth="lg">
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button component={Link} to={ROUTES.home} variant="text" size="small">
          ← ホームへ戻る
        </Button>
        <Button
          component={Link}
          to={ROUTES.contestRanking(safeContestId)}
          variant="outlined"
          color="primary"
        >
          順位表を見る
        </Button>
      </Box>

      <Card elevation={2} sx={{ mb: 4 }}>
        <CardContent sx={{ p: 4 }}>
          {meta && (
            <Box sx={{ mb: 3 }}>
              <Typography variant="h4" sx={{ fontWeight: 'bold' }} gutterBottom>
                {meta.title}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                コンテストID: {meta.id}
              </Typography>
              <Divider sx={{ mt: 2 }} />
            </Box>
          )}

          {/* コンテスト概要のマークダウンを描画 */}
          <MarkdownRenderer content={content} />
        </CardContent>
      </Card>

      {/* 問題一覧セクション */}
      <Card elevation={2}>
        <CardContent sx={{ p: 4 }}>
          <Typography variant="h6" sx={{ fontWeight: 'bold' }} gutterBottom>
            問題一覧
          </Typography>
          <Divider sx={{ mb: 2 }} />

          {isBeforeStart ? (
            <Alert severity="info">
              コンテスト開始前のため、問題はまだ公開されていません。開始時刻になると自動的に表示されます。
            </Alert>
          ) : !meta || problems.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              このコンテストにはまだ問題が登録されていません。
            </Typography>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead sx={{ bgcolor: COLORS.bgTableHeadLegacy }}>
                  <TableRow>
                    <TableCell>問題ID</TableCell>
                    <TableCell>問題名</TableCell>
                    <TableCell align="right">配点</TableCell>
                    <TableCell align="right">実行時間制限</TableCell>
                    <TableCell align="right">メモリ制限</TableCell>
                    <TableCell align="center">操作</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {problems.map((prob) => (
                    <TableRow key={prob.id} hover>
                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
                        {prob.id}
                      </TableCell>
                      <TableCell>
                        <Typography
                          component={Link}
                          to={ROUTES.problemDetail(safeContestId, prob.id)}
                          color="primary"
                          sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                        >
                          {prob.title}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{prob.score} 点</TableCell>
                      <TableCell align="right">{prob.time_limit} sec</TableCell>
                      <TableCell align="right">{prob.memory_limit} MB</TableCell>
                      <TableCell align="center">
                        <Button
                          component={Link}
                          to={ROUTES.problemDetail(safeContestId, prob.id)}
                          variant="contained"
                          color="secondary"
                          size="small"
                        >
                          解く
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
    </Container>
  );
}