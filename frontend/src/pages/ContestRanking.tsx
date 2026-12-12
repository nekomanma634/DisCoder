import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Container,
  Card,
  CardContent,
  Typography,
  Box,
  CircularProgress,
  Button,
  Divider,
  Chip,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Alert,
  Tooltip,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';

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
  problems?: ProblemMeta[];
}

interface SolvedProblem {
  score: number;
  ac_time: string;
}

interface RankingEntry {
  rank: number;
  username: string;
  score: number;
  last_ac: string | null;
  solved?: Record<string, SolvedProblem>;
}

interface ContestRankingData {
  contest_id: string;
  updated_at: string;
  rankings: RankingEntry[];
}

function getContestStatus(startIso?: string, endIso?: string) {
  if (!startIso || !endIso) return { label: '予定', color: 'default' as const };
  const now = Date.now();
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (isNaN(start) || isNaN(end)) return { label: '予定', color: 'default' as const };
  if (now < start) return { label: '開催予定', color: 'info' as const };
  if (now <= end) return { label: '開催中', color: 'error' as const };
  return { label: '終了', color: 'default' as const };
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatTimeOnly(iso: string | null | undefined): string {
  if (!iso) return '--:--:--';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString('ja-JP', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function formatElapsed(startIso: string | undefined, acIso: string | null | undefined): string {
  if (!startIso || !acIso) return '-';
  const start = new Date(startIso).getTime();
  const ac = new Date(acIso).getTime();
  if (isNaN(start) || isNaN(ac)) return '-';

  // Admin特例提出などで開始前ACになった場合は時刻をそのまま返す
  if (ac < start) return formatTimeOnly(acIso);

  const totalSec = Math.floor((ac - start) / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

function getRankBadge(rank: number): string {
  if (rank === 1) return '🥇 1';
  if (rank === 2) return '🥈 2';
  if (rank === 3) return '🥉 3';
  return String(rank);
}

function getRowBgColor(rank: number): string | undefined {
  if (rank === 1) return 'rgba(255, 215, 0, 0.10)';
  if (rank === 2) return 'rgba(192, 192, 192, 0.12)';
  if (rank === 3) return 'rgba(205, 127, 50, 0.08)';
  return undefined;
}

export default function ContestRanking() {
  const { contestId } = useParams();
  const navigate = useNavigate();

  const [contests, setContests] = useState<ContestMeta[]>([]);
  const [selectedId, setSelectedId] = useState<string>(contestId || '');
  const [meta, setMeta] = useState<ContestMeta | null>(null);
  const [rankingData, setRankingData] = useState<ContestRankingData | null>(null);
  const [loadingContests, setLoadingContests] = useState(true);
  const [loadingRanking, setLoadingRanking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (contestId) {
      setSelectedId(contestId);
    }
  }, [contestId]);

  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL;
    fetch(`${baseUrl}contests/index.json?t=${Date.now()}`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('index.json not found');
        }
        return res.json();
      })
      .then((list: ContestMeta[]) => {
        const safeList = Array.isArray(list) ? list : [];
        safeList.sort(
          (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
        );
        setContests(safeList);

        if (!contestId && safeList.length > 0) {
          const now = Date.now();
          const active = safeList.find((c) => {
            const s = new Date(c.start_time).getTime();
            const e = new Date(c.end_time).getTime();
            return !isNaN(s) && !isNaN(e) && now >= s && now <= e;
          });
          setSelectedId((active || safeList[0]).id);
        }
      })
      .catch(() => {
        setContests([]);
      })
      .finally(() => {
        setLoadingContests(false);
      });
  }, [contestId]);

  const fetchContestRanking = useCallback(async (targetId: string) => {
    if (!targetId) return;
    setLoadingRanking(true);
    setErrorMsg(null);
    const baseUrl = import.meta.env.BASE_URL;
    const cacheBust = `?t=${Date.now()}`;

    const fetchRanking = fetch(`${baseUrl}contests/${targetId}/ranking.json${cacheBust}`).then(
      (res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('ランキングファイル (ranking.json) が見つかりません。');
        }
        return res.json() as Promise<ContestRankingData>;
      }
    );

    const fetchMeta = fetch(`${baseUrl}contests/${targetId}/meta.json${cacheBust}`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) return null;
        return res.json() as Promise<ContestMeta>;
      })
      .catch(() => null);

    try {
      const [ranking, metaRes] = await Promise.all([fetchRanking, fetchMeta]);
      setRankingData(ranking);
      setMeta(metaRes);
    } catch (err) {
      setRankingData(null);
      setMeta(await fetchMeta);
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ランキングデータの読み込みに失敗しました。'
      );
    } finally {
      setLoadingRanking(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) {
      fetchContestRanking(selectedId);
    }
  }, [selectedId, fetchContestRanking]);

  const problems = useMemo(() => meta?.problems ?? [], [meta]);

  const maxScore = useMemo(() => {
    if (problems.length === 0) return null;
    return problems.reduce((sum, p) => sum + (p.score || 0), 0);
  }, [problems]);

  // 各問題のAC人数を集計（検索フィルタ前の全参加者ベース）
  const acCountByProblem = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of problems) {
      counts[p.id] = 0;
    }
    for (const entry of rankingData?.rankings ?? []) {
      if (!entry.solved) continue;
      for (const probId of Object.keys(entry.solved)) {
        counts[probId] = (counts[probId] || 0) + 1;
      }
    }
    return counts;
  }, [problems, rankingData]);

  const filteredRankings = useMemo(() => {
    const list = rankingData?.rankings || [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter((entry) => entry.username.toLowerCase().includes(q));
  }, [rankingData, searchQuery]);

  const handleContestChange = (newId: string) => {
    setSelectedId(newId);
    navigate(`/contests/${newId}/ranking`);
  };

  if (loadingContests && !selectedId) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (!selectedId && contests.length === 0) {
    return (
      <Container maxWidth="lg">
        <Alert severity="info">
          公開されているコンテストがありません。Discord で `/export_web` を実行してデータを出力してください。
        </Alert>
      </Container>
    );
  }

  const status = getContestStatus(meta?.start_time, meta?.end_time);
  const totalParticipants = rankingData?.rankings.length ?? 0;

  return (
    <Container maxWidth="lg">
      {/* 上部ナビゲーション */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: 2,
          flexWrap: 'wrap',
          gap: 1,
        }}
      >
        <Button component={Link} to={`/contests/${selectedId}`} variant="text" size="small">
          ← コンテストページへ戻る
        </Button>

        {contests.length > 0 && (
          <FormControl size="small" sx={{ minWidth: 240, bgcolor: 'background.paper' }}>
            <InputLabel id="contest-select-label">コンテスト切替</InputLabel>
            <Select
              labelId="contest-select-label"
              value={contests.some((c) => c.id === selectedId) ? selectedId : ''}
              label="コンテスト切替"
              onChange={(e) => handleContestChange(e.target.value)}
            >
              {contests.map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.title} ({c.id})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
      </Box>

      {/* ヘッダーカード */}
      <Card elevation={2} sx={{ mb: 3, borderTop: '4px solid #F1C40F' }}>
        <CardContent sx={{ p: 3 }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              flexWrap: 'wrap',
              gap: 2,
            }}
          >
            <Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5, flexWrap: 'wrap' }}>
                <EmojiEventsIcon sx={{ color: '#F1C40F' }} />
                <Typography variant="h5" fontWeight="bold">
                  {meta?.title ? `${meta.title} 順位表` : `コンテスト順位表 (${selectedId})`}
                </Typography>
                <Chip label={status.label} color={status.color} size="small" />
              </Box>
              <Typography variant="body2" color="text.secondary">
                コンテストID: <code>{selectedId}</code>
                {rankingData?.updated_at && ` ／ 最終更新: ${formatDateTime(rankingData.updated_at)}`}
                {rankingData && ` ／ 参加者: ${totalParticipants} 名`}
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
              <TextField
                size="small"
                placeholder="ユーザー名で検索"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon fontSize="small" color="action" />
                    </InputAdornment>
                  ),
                }}
              />
              <Button
                variant="outlined"
                size="medium"
                startIcon={<RefreshIcon />}
                onClick={() => fetchContestRanking(selectedId)}
                disabled={loadingRanking}
              >
                更新
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* 順位表マトリクス */}
      <Card elevation={2}>
        <CardContent sx={{ p: 3 }}>
          {loadingRanking ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
              <CircularProgress />
            </Box>
          ) : errorMsg ? (
            <Alert severity="warning">
              {errorMsg} Discord で `/export_web contest:{selectedId}` を実行するか、次回の自動更新をお待ちください。
            </Alert>
          ) : !rankingData || totalParticipants === 0 ? (
            <Typography variant="body1" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
              このコンテストにはまだ参加者がいません。Discord で `/join_contest contest:{selectedId}` から参加できます。
            </Typography>
          ) : filteredRankings.length === 0 ? (
            <Typography variant="body1" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
              「{searchQuery}」に一致する参加者は見つかりませんでした。
            </Typography>
          ) : (
            <>
              <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#f8f9fa' }}>
                    <TableRow>
                      <TableCell align="center" sx={{ minWidth: 72, fontWeight: 'bold' }}>
                        順位
                      </TableCell>
                      <TableCell sx={{ minWidth: 150, fontWeight: 'bold' }}>
                        ユーザー名
                      </TableCell>
                      <TableCell
                        align="center"
                        sx={{ minWidth: 110, fontWeight: 'bold', borderRight: '2px solid #e0e0e0' }}
                      >
                        総得点:
                        {maxScore !== null && (
                          <Typography variant="caption" display="block" color="text.secondary">
                            {maxScore}
                          </Typography>
                        )}
                      </TableCell>
                      {problems.map((prob) => (
                        <TableCell key={prob.id} align="center" sx={{ minWidth: 96, fontWeight: 'bold' }}>
                          <Tooltip title={prob.title} arrow>
                            <Typography
                              component={Link}
                              to={`/contests/${selectedId}/tasks/${prob.id}`}
                              variant="subtitle2"
                              fontWeight="bold"
                              color="primary"
                              sx={{
                                textDecoration: 'none',
                                fontFamily: 'monospace',
                                '&:hover': { textDecoration: 'underline' },
                              }}
                            >
                              {prob.id}
                            </Typography>
                          </Tooltip>
                          <Typography variant="caption" display="block" color="text.secondary">
                            _{prob.score}点
                          </Typography>
                        </TableCell>
                      ))}
                    </TableRow>
                  </TableHead>

                  <TableBody>
                    {filteredRankings.map((entry) => (
                      <TableRow
                        key={`${entry.rank}-${entry.username}`}
                        hover
                        sx={{ bgcolor: getRowBgColor(entry.rank) }}
                      >
                        <TableCell align="center" sx={{ fontWeight: 'bold', fontSize: '0.95rem', py: 1.25 }}>
                          {getRankBadge(entry.rank)}
                        </TableCell>

                        <TableCell sx={{ fontWeight: entry.rank <= 3 ? 'bold' : 'normal', py: 1.25 }}>
                          {entry.username}
                        </TableCell>

                        <TableCell
                          align="center"
                          sx={{ borderRight: '2px solid #e0e0e0', py: 1.25 }}
                        >
                          <Tooltip
                            title={
                              entry.last_ac
                                ? `最終AC時刻: ${formatTimeOnly(entry.last_ac)}`
                                : 'ACなし'
                            }
                            arrow
                          >
                            <Box>
                              <Typography variant="body2" fontWeight="bold" color="primary">
                                {entry.score}
                              </Typography>
                              <Typography
                                variant="caption"
                                display="block"
                                color="text.secondary"
                                sx={{ fontFamily: 'monospace', lineHeight: 1.2 }}
                              >
                                {formatElapsed(meta?.start_time, entry.last_ac)}
                              </Typography>
                            </Box>
                          </Tooltip>
                        </TableCell>

                        {problems.map((prob) => {
                          const ac = entry.solved?.[prob.id];
                          return (
                            <TableCell key={prob.id} align="center" sx={{ py: 1.25 }}>
                              {ac ? (
                                <Tooltip title={`AC時刻: ${formatTimeOnly(ac.ac_time)}`} arrow>
                                  <Box>
                                    <Typography
                                      variant="body2"
                                      fontWeight="bold"
                                      sx={{ color: '#2e7d32', lineHeight: 1.3 }}
                                    >
                                      {ac.score}
                                    </Typography>
                                    <Typography
                                      variant="caption"
                                      display="block"
                                      color="text.secondary"
                                      sx={{ fontFamily: 'monospace', lineHeight: 1.2 }}
                                    >
                                      {formatElapsed(meta?.start_time, ac.ac_time)}
                                    </Typography>
                                  </Box>
                                </Tooltip>
                              ) : (
                                <Typography variant="body2" color="text.disabled">
                                  -
                                </Typography>
                              )}
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    ))}

                    {/* 問題別 AC 人数サマリー行 */}
                    {problems.length > 0 && (
                      <TableRow sx={{ bgcolor: '#fafafa', borderTop: '2px solid #e0e0e0' }}>
                        <TableCell colSpan={3} align="right" sx={{ fontWeight: 'bold', borderRight: '2px solid #e0e0e0' }}>
                          正解者数 / 参加者数
                        </TableCell>
                        {problems.map((prob) => {
                          const solvedCount = acCountByProblem[prob.id] || 0;
                          const rate =
                            totalParticipants > 0
                              ? Math.round((solvedCount / totalParticipants) * 100)
                              : 0;
                          return (
                            <TableCell key={prob.id} align="center">
                              <Typography variant="body2" fontWeight="bold">
                                {solvedCount} / {totalParticipants}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                ({rate}%)
                              </Typography>
                            </TableCell>
                          );
                        })}
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>

              <Divider sx={{ my: 2 }} />
              <Typography variant="caption" color="text.secondary">
                ※ 同点の場合は、最後に初ACを獲得した時刻が早い参加者が上位になります。各セルにカーソルを合わせると正確な AC 時刻を確認できます。
              </Typography>
            </>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}