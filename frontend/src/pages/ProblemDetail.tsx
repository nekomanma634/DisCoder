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
} from '@mui/material';
import MarkdownRenderer from '../components/MarkdownRenderer';
import CopyableCodeBlock from '../components/CopyableCodeBlock';

interface ProblemConfig {
  time_limit: number;
  memory_limit: number;
  score: number;
}

interface ContestMeta {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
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

export default function ProblemDetail() {
  const { contestId, taskId } = useParams();
  const [meta, setMeta] = useState<ContestMeta | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);
  const [content, setContent] = useState('');
  const [config, setConfig] = useState<ProblemConfig | null>(null);
  const [problemLoading, setProblemLoading] = useState(false);
  const [tabIndex, setTabIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  // 1. 先にコンテストの meta.json を取得して開始時刻を確認する
  useEffect(() => {
    if (!contestId) return;
    setMetaLoading(true);
    setMeta(null);
    setContent('');
    setConfig(null);
    const baseUrl = import.meta.env.BASE_URL;

    fetch(`${baseUrl}contests/${contestId}/meta.json`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) return null;
        return res.json() as Promise<ContestMeta>;
      })
      .catch(() => null)
      .then((metaData) => {
        setMeta(metaData);
        setNow(Date.now());
        setMetaLoading(false);
      });
  }, [contestId]);

  const startMs = meta?.start_time ? new Date(meta.start_time).getTime() : NaN;
  const isBeforeStart = !metaLoading && !isNaN(startMs) && now < startMs;

  useEffect(() => {
    if (!isBeforeStart) return;
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isBeforeStart]);

  // 2. 開始時刻以降になってから初めて問題文と設定を取得する
  useEffect(() => {
    if (!contestId || !taskId || metaLoading || isBeforeStart) return;
    setProblemLoading(true);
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
      setProblemLoading(false);
    });
  }, [contestId, taskId, metaLoading, isBeforeStart]);

  if (metaLoading || problemLoading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (isBeforeStart && meta) {
    return (
      <Container maxWidth="lg">
        <Box sx={{ mb: 2 }}>
          <Button component={Link} to={`/contests/${contestId}`} variant="text" size="small">
            ← コンテストページへ戻る
          </Button>
        </Box>

        <Card elevation={2}>
          <CardContent sx={{ p: 5, textAlign: 'center' }}>
            <Typography variant="h6" sx={{ fontWeight: 'bold', mb: 1 }}>
              コンテスト開始前のため閲覧できません
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
              開始時刻（{formatDateTime(meta.start_time)}）になると自動で問題文が表示されます。
            </Typography>
            <Typography
              variant="h4"
              sx={{ fontFamily: 'monospace', fontWeight: 'bold', color: '#0969da', mb: 3 }}
            >
              開始まで {formatCountdown(startMs - now)}
            </Typography>
            <Button component={Link} to={`/contests/${contestId}`} variant="outlined">
              コンテスト概要へ戻る
            </Button>
          </CardContent>
        </Card>
      </Container>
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