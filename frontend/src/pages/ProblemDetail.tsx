import { useState } from 'react';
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
  isBeforeStart: boolean;
}

const INITIAL_PROBLEM: ProblemPageData = {
  content: '',
  config: null,
  isBeforeStart: false,
};

export default function ProblemDetail() {
  const { contestId, taskId } = useParams();
  const safeContestId = contestId ?? '';
  const safeTaskId = taskId ?? '';
  const [tabIndex, setTabIndex] = useState(0);

  const { data, loading } = useAsyncData(
    async (signal): Promise<ProblemPageData> => {
      const contestDetail = await discoderApi.getContestDetail(safeContestId, signal);
      const startTime = contestDetail.meta?.start_time;
      const startMs = startTime ? new Date(startTime).getTime() : NaN;
      const isBeforeStart = !Number.isNaN(startMs) && Date.now() < startMs;

      if (isBeforeStart) {
        return { content: '', config: null, isBeforeStart: true };
      }

      const problem = await discoderApi.getProblemDetail(safeContestId, safeTaskId, signal);
      return { ...problem, isBeforeStart: false };
    },
    [safeContestId, safeTaskId],
    { initialData: INITIAL_PROBLEM, enabled: Boolean(contestId && taskId) }
  );

  if (loading) {
    return <LoadingSpinner mt={10} />;
  }

  const { content, config, isBeforeStart } = data;

  if (isBeforeStart) {
    return (
      <Container maxWidth="lg">
        <Box sx={{ mb: 2 }}>
          <Button component={Link} to={ROUTES.contestDetail(safeContestId)} variant="text" size="small">
            ← コンテストページへ戻る
          </Button>
        </Box>
        <Alert severity="warning">
          このコンテストはまだ開始されていないため、問題文を閲覧できません。開始時刻になってから再度アクセスしてください。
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

            {content.trim() === '' ? (
              <Alert severity="info" sx={{ mt: 2 }}>
                問題文がまだ公開されていません。コンテスト開始直後の場合は、数十秒待ってからページを再読み込みしてください。
              </Alert>
            ) : (
              <MarkdownRenderer content={content} />
            )}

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