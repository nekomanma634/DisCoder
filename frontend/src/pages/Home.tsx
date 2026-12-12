import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Container,
  Grid,
  Card,
  CardContent,
  Typography,
  Box,
  Button,
  Divider,
  List,
  ListItem,
  ListItemText,
  Chip,
  CircularProgress,
} from '@mui/material';

interface ContestSummary {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  problems?: { id: string; title: string; score: number }[];
}

function formatRange(startIso: string, endIso: string): string {
  if (!startIso || !endIso) return '開催日時未設定';
  const start = new Date(startIso);
  const end = new Date(endIso);
  if (isNaN(start.getTime()) || isNaN(end.getTime())) return `${startIso} ~ ${endIso}`;

  const datePart = start.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const startTime = start.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
  const endTime = end.toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' });
  return `${datePart} ${startTime} ~ ${endTime}`;
}

function getContestStatus(startIso: string, endIso: string) {
  const now = Date.now();
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (isNaN(start) || isNaN(end)) return { label: '予定', color: 'default' as const };
  if (now < start) return { label: '開催予定', color: 'info' as const };
  if (now <= end) return { label: '開催中', color: 'error' as const };
  return { label: '終了', color: 'default' as const };
}

export default function Home() {
  const [contests, setContests] = useState<ContestSummary[]>([]);
  const [loading, setLoading] = useState(true);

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

  return (
    <Container maxWidth="lg">
      <Grid container spacing={4}>
        {/* 左カラム (メインコンテンツ) */}
        <Grid item xs={12} md={8}>
          {/* 開催中 / 予定されているコンテスト */}
          <Card sx={{ mb: 4, borderTop: '4px solid #3498DB' }}>
            <CardContent>
              <Typography variant="h6" fontWeight="bold" gutterBottom>
                🔴 開催中 / 予定されているコンテスト
              </Typography>
              <Divider sx={{ mb: 2 }} />

              {loading ? (
                <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                  <CircularProgress size={28} />
                </Box>
              ) : contests.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                  公開されているコンテストがありません。Discordで `/export_web` を実行してデータを出力してください。
                </Typography>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  {contests.map((contest) => {
                    const status = getContestStatus(contest.start_time, contest.end_time);
                    return (
                      <Box
                        key={contest.id}
                        sx={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          p: 1.5,
                          bgcolor: '#f8f9fa',
                          borderRadius: 1,
                          gap: 2,
                        }}
                      >
                        <Box>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                            <Chip label={status.label} color={status.color} size="small" />
                            <Typography
                              component={Link}
                              to={`/contests/${contest.id}`}
                              variant="subtitle1"
                              fontWeight="bold"
                              color="primary"
                              sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                            >
                              {contest.title}
                            </Typography>
                          </Box>
                          <Typography variant="body2" color="text.secondary">
                            {formatRange(contest.start_time, contest.end_time)}
                            {contest.problems ? `（全${contest.problems.length}問）` : ''}
                          </Typography>
                        </Box>
                        <Button
                          component={Link}
                          to={`/contests/${contest.id}`}
                          variant="contained"
                          color="secondary"
                          size="small"
                          sx={{ flexShrink: 0 }}
                        >
                          コンテストへ
                        </Button>
                      </Box>
                    );
                  })}
                </Box>
              )}
            </CardContent>
          </Card>

          {/* お知らせ */}
          <Card>
            <CardContent>
              <Typography variant="h6" fontWeight="bold" gutterBottom>
                📢 お知らせ
              </Typography>
              <Divider />
              <List>
                <ListItem divider>
                  <Chip label="アップデート" color="success" size="small" sx={{ mr: 2 }} />
                  <ListItemText primary="ジャッジシステムのメモリ計測機能を強化しました" secondary="2026/11/10" />
                </ListItem>
                <ListItem divider>
                  <Chip label="ニュース" color="info" size="small" sx={{ mr: 2 }} />
                  <ListItemText primary="Discoderプラットフォームのβ版を公開しました！" secondary="2026/11/01" />
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>

        {/* 右カラム (サイドバー) */}
        <Grid item xs={12} md={4}>
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                ログイン
              </Typography>
              <Typography variant="body2" color="text.secondary" paragraph>
                Discordアカウントを連携して、コンテストに参加しましょう。
              </Typography>
              <Button variant="outlined" fullWidth color="primary" sx={{ textTransform: 'none', fontWeight: 'bold' }}>
                Discordでログイン
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Typography variant="subtitle1" fontWeight="bold" gutterBottom>
                クイックリンク
              </Typography>
              <Divider sx={{ mb: 1 }} />
              <List dense>
                <ListItem component="a" href="#" sx={{ color: 'primary.main' }}>
                  <ListItemText primary="📝 Discoderの歩き方" />
                </ListItem>
                <ListItem component="a" href="#" sx={{ color: 'primary.main' }}>
                  <ListItemText primary="🏆 レーティングシステムについて" />
                </ListItem>
                <ListItem component="a" href="#" sx={{ color: 'primary.main' }}>
                  <ListItemText primary="💻 提出ルールの詳細" />
                </ListItem>
              </List>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Container>
  );
}