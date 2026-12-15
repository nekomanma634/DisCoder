import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Container,
  Card,
  CardContent,
  Box,
  Tabs,
  Tab,
  Button,
  Typography,
  Chip,
  Divider,
} from '@mui/material';
import MarkdownRenderer from '../components/MarkdownRenderer';
import CopyableCodeBlock from '../components/CopyableCodeBlock';
import LoadingSpinner from '../components/LoadingSpinner';
import type { ProblemConfig } from '../types/discoder';
import { fetchPublicJsonOrDefault, fetchPublicMarkdown } from '../utils/fetch';

const NOT_FOUND_MARKDOWN = '### 404\n問題のMarkdownファイルが見つかりません。';

export default function ProblemDetail() {
  const { contestId, taskId } = useParams();
  const [content, setContent] = useState('');
  const [config, setConfig] = useState<ProblemConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [tabIndex, setTabIndex] = useState(0);

  useEffect(() => {
    if (!contestId || !taskId) return;
    setLoading(true);

    const problemBasePath = `contests/${contestId}/problems/${taskId}`;

    Promise.all([
      fetchPublicMarkdown(`${problemBasePath}/statement.md`, NOT_FOUND_MARKDOWN),
      fetchPublicJsonOrDefault<ProblemConfig | null>(`${problemBasePath}/config.json`, null),
    ]).then(([mdText, cfg]) => {
      setContent(mdText);
      setConfig(cfg);
      setLoading(false);
    });
  }, [contestId, taskId]);

  if (loading) {
    return <LoadingSpinner mt={10} />;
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
              <Typography variant="h5" gutterBottom sx={{ fontWeight: 'bold' }}>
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