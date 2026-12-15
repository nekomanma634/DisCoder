import { useParams, Link } from 'react-router-dom';
import {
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

export default function ContestDetail() {
  const { contestId } = useParams();
  const safeContestId = contestId ?? '';

  const { data, loading } = useAsyncData(
    (signal) => discoderApi.getContestDetail(safeContestId, signal),
    [safeContestId],
    { initialData: INITIAL_DETAIL, enabled: Boolean(contestId) }
  );

  if (loading) {
    return <LoadingSpinner mt={10} />;
  }

  const { content, meta } = data;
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

          {!meta || problems.length === 0 ? (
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