import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Container,
  Card,
  CardContent,
  Box,
  Tabs,
  Tab,
  CircularProgress,
  Button,
  Typography,
  Chip,
  Divider,
  Tooltip,
} from '@mui/material';
import MarkdownRenderer from '../components/MarkdownRenderer';
import CopyableCodeBlock from '../components/CopyableCodeBlock';

interface ProblemConfig {
  time_limit: number;
  memory_limit: number;
  score: number;
}

const stripFrontmatter = (md: string) =>
  md.replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

export default function ProblemDetail() {
  const { contestId, taskId } = useParams();
  const [content, setContent] = useState('');
  const [config, setConfig] = useState<ProblemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [tabIndex, setTabIndex] = useState(0);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const submitCommand = `/submit contest:${contestId} problem:${taskId}`;

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1500);
    });
  };

  useEffect(() => {
    if (!contestId || !taskId) return;
    setLoading(true);
    const baseUrl = import.meta.env.BASE_URL;

    const fetchMd = fetch(`${baseUrl}contests/${contestId}/problems/${taskId}/statement.md`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('問題が見つかりません');
        }
        return res.text();
      })
      .then((text) => stripFrontmatter(text))
      .catch(() => '### 404\n問題のMarkdownファイルが見つかりません。');

    const fetchConfig = fetch(`${baseUrl}contests/${contestId}/problems/${taskId}/config.json`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) return null;
        return res.json() as Promise<ProblemConfig>;
      })
      .catch(() => null);

    Promise.all([fetchMd, fetchConfig]).then(([mdText, cfg]) => {
      setContent(mdText);
      setConfig(cfg);
      setLoading(false);
    });
  }, [contestId, taskId]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Container maxWidth="lg">
      <Box sx={{ mb: 2 }}>
        <Button component={Link} to={`/contests/${contestId}`} variant="text" size="small">
          ← コンテストページへ戻る
        </Button>
      </Box>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tabIndex} onChange={(_, val) => setTabIndex(val)} textColor="primary">
          <Tab label="問題文" />
          <Tab label="提出" />
        </Tabs>
      </Box>

      {tabIndex === 0 && (
        <Card elevation={2}>
          <CardContent sx={{ p: 4 }}>
            <Box sx={{ mb: 2 }}>
              <Typography variant="h5" fontWeight="bold" gutterBottom>
                {taskId}
              </Typography>
              {config && (
                <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', mb: 2 }}>
                  <Chip label={`配点: ${config.score} 点`} color="primary" size="small" />
                  <Chip label={`実行時間制限: ${config.time_limit} sec`} variant="outlined" size="small" />
                  <Chip label={`メモリ制限: ${config.memory_limit} MB`} variant="outlined" size="small" />
                </Box>
              )}
              <Divider />
            </Box>

            <MarkdownRenderer content={content} />

            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'center' }}>
              <Button variant="contained" color="secondary" size="large" onClick={() => setTabIndex(1)}>
                提出画面へ
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {tabIndex === 1 && (
        <Card elevation={2}>
          <CardContent sx={{ p: 4 }}>
            <Typography variant="body1" gutterBottom>
              Discordのコマンドでコードを提出してください：
            </Typography>
            <CopyableCodeBlock
              code={`/submit contest:${contestId} problem:${taskId} file:<ソースコード>`}
              copyText={`/submit contest:${contestId} problem:${taskId}`}
              variant="dark"
            />
          </CardContent>
        </Card>
      )}
    </Container>
  );
}