import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Container,
  Card,
  CardContent,
  Typography,
  Box,
  CircularProgress,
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
import MarkdownRenderer from '../components/MarkdownRenderer';

interface ProblemMeta {
  id: string;
  title: string;
  score: number;
  time_limit: number;
  memory_limit: number;
}

interface ContestMeta {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  problems: ProblemMeta[];
}

const stripFrontmatter = (md: string) =>
  md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatCountdown(diffMs: number): string {
  const totalSec = Math.max(0, Math.ceil(diffMs / 1000));
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (days > 0) {
    return `${days}日 ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

export default function ContestDetail() {
  const { contestId } = useParams();
  const [content, setContent] = useState('');
  const [meta, setMeta] = useState<ContestMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!contestId) return;
    setLoading(true);
    const baseUrl = import.meta.env.BASE_URL;

    const fetchMd = fetch(`${baseUrl}contests/${contestId}/contest.md`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('コンテストが見つかりません');
        }
        return res.text();
      })
      .then((text) => stripFrontmatter(text))
      .catch(
        () =>
          '### 404\nお探しのコンテストMarkdownファイルが見つかりません。Goの `/export_web` コマンドが実行されているか確認してください。'
      );

    const fetchMeta = fetch(`${baseUrl}contests/${contestId}/meta.json`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) return null;
        return res.json() as Promise<ContestMeta>;
      })
      .catch(() => null);

    Promise.all([fetchMd, fetchMeta]).then(([mdText, metaData]) => {
      setContent(mdText);
      setMeta(metaData);
      setNow(Date.now());
      setLoading(false);
    });
  }, [contestId]);

  const startMs = meta?.start_time ? new Date(meta.start_time).getTime() : NaN;
  const isBeforeStart = !isNaN(startMs) && now < startMs;

  useEffect(() => {
    if (!isBeforeStart) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isBeforeStart]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="lg">
      <Box sx={{ mb: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Button component={Link} to="/" variant="text" size="small">
          ← ホームへ戻る
        </Button>
        <Button
          component={Link}
          to={`/contests/${contestId}/ranking`}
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

          {isBeforeStart && meta ? (
            <Box
              sx={{
                py: 4,
                px: 2,
                textAlign: 'center',
                bgcolor: '#f6f8fa',
                border: '1px solid #d0d7de',
                borderRadius: 1.5,
              }}
            >
              <Typography variant="subtitle1" sx={{ fontWeight: 'bold', mb: 0.75 }}>
                コンテスト開始前です
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
                問題一覧は開始時刻（{formatDateTime(meta.start_time)}）になると自動で公開されます。
              </Typography>
              <Typography
                variant="h5"
                sx={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#0969da' }}
              >
                開始まで {formatCountdown(startMs - now)}
              </Typography>
            </Box>
          ) : !meta || meta.problems.length === 0 ? (
            <Typography variant="body2" color="text.secondary">
              このコンテストにはまだ問題が登録されていません。
            </Typography>
          ) : (
            <TableContainer component={Paper} variant="outlined">
              <Table>
                <TableHead sx={{ bgcolor: '#f8f9fa' }}>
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
                  {meta.problems.map((prob) => (
                    <TableRow key={prob.id} hover>
                      <TableCell sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
                        {prob.id}
                      </TableCell>
                      <TableCell>
                        <Typography
                          component={Link}
                          to={`/contests/${contestId}/tasks/${prob.id}`}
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
                          to={`/contests/${contestId}/tasks/${prob.id}`}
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