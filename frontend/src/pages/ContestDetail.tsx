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

export default function ContestDetail() {
  const { contestId } = useParams();
  const [content, setContent] = useState('');
  const [meta, setMeta] = useState<ContestMeta | null>(null);
  const [loading, setLoading] = useState(true);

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
      setLoading(false);
    });
  }, [contestId]);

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

          {!meta || meta.problems.length === 0 ? (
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