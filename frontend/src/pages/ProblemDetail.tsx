import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Alert,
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
import { discoderApi, type ProblemDetailBundle } from '../api/discoderApi';
import CopyableCodeBlock from '../components/CopyableCodeBlock';
import LoadingSpinner from '../components/LoadingSpinner';
import MarkdownRenderer from '../components/MarkdownRenderer';
import { ROUTES } from '../constants/routes';
import { useAsyncData } from '../hooks/useAsyncData';

interface ProblemPageData extends ProblemDetailBundle {
  startMs: number;
}

const INITIAL_PROBLEM: ProblemPageData = {
  content: '',
  config: null,
  startMs: NaN,
};
const MAX_TIMEOUT_MS = 2_147_483_647;

export default function ProblemDetail() {
  const { contestId, taskId } = useParams();
  const safeContestId = contestId ?? '';
  const safeTaskId = taskId ?? '';
  const [tabIndex, setTabIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [reloadKey, setReloadKey] = useState(0);

  const { data, loading } = useAsyncData(
    async (signal): Promise<ProblemPageData> => {
      const contestDetail = await discoderApi.getContestDetail(safeContestId, signal);
      const startTime = contestDetail.meta?.start_time;
      const startMs = startTime ? new Date(startTime).getTime() : NaN;

      if (!Number.isNaN(startMs) && Date.now() < startMs) {
        return { content: '', config: null, startMs };
      }

      const problem = await discoderApi.getProblemDetail(safeContestId, safeTaskId, signal);
      return { ...problem, startMs };
    },
    [safeContestId, safeTaskId, reloadKey],
    { initialData: INITIAL_PROBLEM, enabled: Boolean(contestId && taskId) }
  );

  const { content, config, startMs } = data;
  const isBeforeStart = !Number.isNaN(startMs) && now < startMs;

  useEffect(() => {
    if (!isBeforeStart) return;
    const delay = Math.min(Math.max(startMs - Date.now(), 0) + 100, MAX_TIMEOUT_MS);
    const timer = window.setTimeout(() => {
      const current = Date.now();
      setNow(current);
      if (current >= startMs) {
        setReloadKey((k) => k + 1);
      }
    }, delay);
    return () => window.clearTimeout(timer);
  }, [isBeforeStart, startMs, now]);

  if (loading) {
    return <LoadingSpinner mt={10} />;
  }

  if (isBeforeStart) {
    return (
      <Container maxWidth="lg">
        <Box sx={{ mb: 2 }}>
          <Button component={Link} to={ROUTES.contestDetail(safeContestId)} variant="text" size="small">
            ← コンテストページへ戻る
          </Button>
        </Box>
        <Alert severity="warning">
          このコンテストはまだ開始されていないため、問題文を閲覧できません。開始時刻になると自動的に表示されます。
        </Alert>
      </Container>
    );
  }

  return (
    <Container maxWidth="lg">
      <Box sx={{ mb: 2 }}>
        <Button component={Link} to={ROUTES.contestDetail(safeContestId)} variant="text" size="small">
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