import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Container,
  Paper,
  Typography,
  Box,
  CircularProgress,
  Button,
  TextField,
  InputAdornment,
  FormControl,
  Select,
  MenuItem,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
  Tooltip,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';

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
  contest_type?: 'algorithm' | 'heuristic' | string;
  start_time: string;
  end_time: string;
  problems?: ProblemMeta[];
}

interface SolvedProblem {
  score: number;
  raw_score?: number;
  submission_count?: number;
  case_scores?: Record<string, number>;
  ac_time: string;
  is_upsolve?: boolean;
}

interface RankingEntry {
  rank: number;
  username: string;
  score: number;
  last_ac: string | null;
  joined_after_end?: boolean;
  solved?: Record<string, SolvedProblem>;
}

interface ContestRankingData {
  contest_id: string;
  contest_type?: 'algorithm' | 'heuristic' | string;
  score_mode?: string;
  updated_at: string;
  rankings: RankingEntry[];
  upsolve_rankings?: RankingEntry[];
}

type RankingMode = 'official' | 'upsolve';

function getContestPhase(startIso?: string, endIso?: string): 'upcoming' | 'active' | 'ended' {
  if (!startIso || !endIso) return 'upcoming';
  const now = Date.now();
  const start = new Date(startIso).getTime();
  const end = new Date(endIso).getTime();
  if (isNaN(start) || isNaN(end)) return 'upcoming';
  if (now < start) return 'upcoming';
  if (now <= end) return 'active';
  return 'ended';
}

function getScoreModeLabel(mode?: string): string {
  switch (mode) {
    case 'relative_min':
      return '相対スコア（最小化）';
    case 'relative_max':
      return '相対スコア（最大化）';
    case 'absolute_max':
      return '絶対スコア（合算）';
    default:
      return 'スコア最適化';
  }
}

function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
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

function formatElapsed(startIso: string | undefined, acIso: string | null | undefined, isUpsolve?: boolean): string {
  if (!acIso) return '-';
  if (isUpsolve) {
    const d = new Date(acIso);
    if (isNaN(d.getTime())) return '終了後';
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
  }
  if (!startIso) return '-';
  const start = new Date(startIso).getTime();
  const ac = new Date(acIso).getTime();
  if (isNaN(start) || isNaN(ac)) return '-';
  if (ac < start) return formatTimeOnly(acIso);

  const totalSec = Math.floor((ac - start) / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(minutes)}:${pad(seconds)}`;
}

function renderHeuristicTooltip(probId: string, ac: SolvedProblem, scoreMode?: string) {
  const caseEntries = ac.case_scores ? Object.entries(ac.case_scores).sort(([a], [b]) => a.localeCompare(b)) : [];
  return (
    <Box sx={{ fontSize: '0.75rem', lineHeight: 1.55 }}>
      <Box sx={{ fontWeight: 700, mb: 0.25 }}>
        {probId} — {ac.is_upsolve ? '終了後提出' : '本番採用提出'}
      </Box>
      <div>得点: {formatNumber(ac.score)}</div>
      {ac.raw_score !== undefined && scoreMode !== 'absolute_max' && (
        <div>スコア合計: {formatNumber(ac.raw_score)}</div>
      )}
      {ac.submission_count !== undefined && ac.submission_count > 0 && (
        <div>有効提出回数: {ac.submission_count} 回</div>
      )}
      <div>提出時刻: {formatDateTime(ac.ac_time)}</div>
      {caseEntries.length > 0 && (
        <Box sx={{ mt: 0.5, pt: 0.5, borderTop: '1px solid rgba(255,255,255,0.2)', fontFamily: 'monospace' }}>
          {caseEntries.map(([cName, val]) => (
            <div key={cName}>
              {cName}: {formatNumber(val)}
            </div>
          ))}
        </Box>
      )}
    </Box>
  );
}

export default function ContestRanking() {
  const { contestId } = useParams();
  const navigate = useNavigate();

  const [contests, setContests] = useState<ContestMeta[]>([]);
  const [selectedId, setSelectedId] = useState<string>(contestId || '');
  const [meta, setMeta] = useState<ContestMeta | null>(null);
  const [rankingData, setRankingData] = useState<ContestRankingData | null>(null);
  const [mode, setMode] = useState<RankingMode>('official');
  const [loadingContests, setLoadingContests] = useState(true);
  const [loadingRanking, setLoadingRanking] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (contestId) {
      setSelectedId(contestId);
      setMode('official');
    }
  }, [contestId]);

  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL;
    fetch(`${baseUrl}contests/index.json?t=${Date.now()}`)
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || ct.includes('text/html')) throw new Error('index.json not found');
        return res.json();
      })
      .then((list: ContestMeta[]) => {
        const safeList = Array.isArray(list) ? list : [];
        safeList.sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());
        setContests(safeList);
        if (!contestId && safeList.length > 0) {
          setSelectedId(safeList[0].id);
        }
      })
      .catch(() => setContests([]))
      .finally(() => setLoadingContests(false));
  }, [contestId]);

  const fetchContestRanking = useCallback(async (targetId: string) => {
    if (!targetId) return;
    setLoadingRanking(true);
    setErrorMsg(null);
    const baseUrl = import.meta.env.BASE_URL;
    const cacheBust = `?t=${Date.now()}`;

    const fetchRanking = fetch(`${baseUrl}contests/${targetId}/ranking.json${cacheBust}`).then((res) => {
      const ct = res.headers.get('content-type') || '';
      if (!res.ok || ct.includes('text/html')) {
        throw new Error('ランキングファイル (ranking.json) が見つかりません。');
      }
      return res.json() as Promise<ContestRankingData>;
    });

    const fetchMeta = fetch(`${baseUrl}contests/${targetId}/meta.json${cacheBust}`)
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || ct.includes('text/html')) return null;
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
      setErrorMsg(err instanceof Error ? err.message : 'ランキングデータの読み込みに失敗しました。');
    } finally {
      setLoadingRanking(false);
    }
  }, []);

  useEffect(() => {
    if (selectedId) {
      fetchContestRanking(selectedId);
    }
  }, [selectedId, fetchContestRanking]);

  const phase = getContestPhase(meta?.start_time, meta?.end_time);
  const isHeuristic =
    rankingData?.contest_type === 'heuristic' || meta?.contest_type === 'heuristic';
  const scoreMode = rankingData?.score_mode;
  const problems = useMemo(() => meta?.problems ?? [], [meta]);

  const maxScore = useMemo(() => {
    if (isHeuristic || problems.length === 0) return null;
    return problems.reduce((sum, p) => sum + (p.score || 0), 0);
  }, [problems, isHeuristic]);

  const activeList = useMemo(() => {
    if (!rankingData) return [];
    if (mode === 'upsolve') {
      return rankingData.upsolve_rankings ?? rankingData.rankings ?? [];
    }
    return rankingData.rankings ?? [];
  }, [rankingData, mode]);

  const problemStats = useMemo(() => {
    const stats: Record<string, { count: number; maxScore: number; sumScore: number; totalSubs: number }> = {};
    for (const p of problems) {
      stats[p.id] = { count: 0, maxScore: 0, sumScore: 0, totalSubs: 0 };
    }
    for (const entry of activeList) {
      if (!entry.solved) continue;
      for (const [probId, sol] of Object.entries(entry.solved)) {
        if (!stats[probId]) {
          stats[probId] = { count: 0, maxScore: 0, sumScore: 0, totalSubs: 0 };
        }
        stats[probId].count += 1;
        stats[probId].sumScore += sol.score;
        if (sol.score > stats[probId].maxScore) {
          stats[probId].maxScore = sol.score;
        }
        stats[probId].totalSubs += sol.submission_count || 1;
      }
    }
    return stats;
  }, [problems, activeList]);

  const filteredRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter((entry) => entry.username.toLowerCase().includes(q));
  }, [activeList, searchQuery]);

  const handleContestChange = (newId: string) => {
    setSelectedId(newId);
    navigate(`/contests/${newId}/ranking`);
  };

  if (loadingContests && !selectedId) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress size={26} />
      </Box>
    );
  }

  if (!selectedId && contests.length === 0) {
    return (
      <Container maxWidth="lg" sx={{ py: 1 }}>
        <Alert severity="info">公開されているコンテストがありません。</Alert>
      </Container>
    );
  }

  const totalParticipants = activeList.length;
  const officialCount = rankingData?.rankings?.length ?? 0;
  const upsolveCount = (rankingData?.upsolve_rankings ?? rankingData?.rankings ?? []).length;

  return (
    <Container maxWidth="lg" sx={{ py: 1 }}>
      {/* 上部パンくず & コンテスト切替 */}
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          mb: 2,
          flexWrap: 'wrap',
          gap: 1.5,
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography
            component={Link}
            to={`/contests/${selectedId}`}
            variant="caption"
            sx={{ color: '#0969da', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
          >
            ← コンテストページへ戻る
          </Typography>
        </Box>

        {contests.length > 0 && (
          <FormControl size="small" sx={{ minWidth: 260, bgcolor: '#ffffff' }}>
            <Select
              value={contests.some((c) => c.id === selectedId) ? selectedId : ''}
              onChange={(e) => handleContestChange(e.target.value)}
              sx={{ fontSize: '0.84rem' }}
            >
              {contests.map((c) => (
                <MenuItem key={c.id} value={c.id} sx={{ fontSize: '0.84rem' }}>
                  {c.title} ({c.id})
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        )}
      </Box>

      {/* メイン順位表パネル */}
      <Paper
        variant="outlined"
        sx={{ borderRadius: 1.5, borderColor: '#d0d7de', overflow: 'hidden', bgcolor: '#ffffff' }}
      >
        {/* ヘッダー帯 */}
        <Box
          sx={{
            px: 2.5,
            py: 1.75,
            bgcolor: '#f6f8fa',
            borderBottom: '1px solid #d0d7de',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 2,
          }}
        >
          <Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
              <Typography variant="h6" sx={{ fontWeight: 700, color: '#24292f' }}>
                {meta?.title ? `${meta.title} 順位表` : `順位表 (${selectedId})`}
              </Typography>
              <Box
                component="span"
                sx={{
                  px: 0.9,
                  py: 0.15,
                  borderRadius: 0.75,
                  border: '1px solid',
                  borderColor: phase === 'active' ? '#cf222e' : phase === 'upcoming' ? '#0969da' : '#d0d7de',
                  color: phase === 'active' ? '#cf222e' : phase === 'upcoming' ? '#0969da' : '#57606a',
                  bgcolor: '#ffffff',
                  fontSize: '0.72rem',
                  fontWeight: 600,
                }}
              >
                {phase === 'active' ? '開催中' : phase === 'upcoming' ? '開催予定' : '終了'}
              </Box>
              {isHeuristic && (
                <Box
                  component="span"
                  sx={{
                    px: 0.9,
                    py: 0.15,
                    borderRadius: 0.75,
                    border: '1px solid #8250df',
                    color: '#8250df',
                    bgcolor: '#fbefff',
                    fontSize: '0.72rem',
                    fontWeight: 600,
                  }}
                >
                  Heuristic{scoreMode ? ` / ${getScoreModeLabel(scoreMode)}` : ''}
                </Box>
              )}
            </Box>
            <Typography variant="caption" sx={{ color: '#57606a', fontFamily: 'monospace' }}>
              ID: {selectedId}
              {rankingData?.updated_at && ` / 更新: ${formatDateTime(rankingData.updated_at)}`}
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <TextField
              size="small"
              placeholder="ユーザー名検索"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              sx={{ bgcolor: '#ffffff', '& input': { fontSize: '0.84rem', py: 0.75 } }}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 16, color: '#57606a' }} />
                  </InputAdornment>
                ),
              }}
            />
            <Button
              variant="outlined"
              size="small"
              startIcon={<RefreshIcon sx={{ fontSize: 16 }} />}
              onClick={() => fetchContestRanking(selectedId)}
              disabled={loadingRanking}
              sx={{
                color: '#24292f',
                borderColor: '#d0d7de',
                bgcolor: '#ffffff',
                '&:hover': { bgcolor: '#f3f4f6', borderColor: '#afb8c1' },
              }}
            >
              更新
            </Button>
          </Box>
        </Box>

        {/* 本番 / 終了後込み 切り替えタブ */}
        <Box
          sx={{
            px: 2,
            borderBottom: '1px solid #d0d7de',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 1,
          }}
        >
          <Tabs
            value={mode}
            onChange={(_, v: RankingMode) => setMode(v)}
            sx={{ minHeight: 42, '& .MuiTab-root': { minHeight: 42, fontSize: '0.84rem', fontWeight: 600 } }}
          >
            <Tab value="official" label={`コンテスト時間内（本番: ${officialCount}名）`} />
            <Tab value="upsolve" label={`終了後込み（Upsolve: ${upsolveCount}名）`} />
          </Tabs>

          <Typography variant="caption" sx={{ color: '#57606a', py: 1 }}>
            {mode === 'official'
              ? isHeuristic
                ? '※ 本番時間内の有効提出のみから相対/絶対スコアを算出した順位表です'
                : '※ レーティング算出の対象となるコンテスト時間内の順位表です'
              : '※ 終了後の提出（青字表示）を含みます。本番順位・ユーザーレーティングには影響しません'}
          </Typography>
        </Box>

        {/* 順位表テーブル本体 */}
        <Box sx={{ p: 2 }}>
          {loadingRanking ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 6 }}>
              <CircularProgress size={26} />
            </Box>
          ) : errorMsg ? (
            <Alert severity="warning">
              {errorMsg} Discord で `/publish_contest contest:{selectedId}` を実行するか、次回の自動更新をお待ちください。
            </Alert>
          ) : totalParticipants === 0 ? (
            <Typography variant="body2" sx={{ py: 4, textAlign: 'center', color: '#57606a' }}>
              {mode === 'official'
                ? 'コンテスト時間内の参加者はまだいません。'
                : 'まだ参加者・提出者がいません。'}
            </Typography>
          ) : filteredRankings.length === 0 ? (
            <Typography variant="body2" sx={{ py: 4, textAlign: 'center', color: '#57606a' }}>
              「{searchQuery}」に一致する参加者は見つかりませんでした。
            </Typography>
          ) : (
            <TableContainer sx={{ border: '1px solid #d0d7de', borderRadius: 1, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: '#f6f8fa' }}>
                  <TableRow sx={{ '& th': { color: '#24292f', fontWeight: 700, fontSize: '0.8rem' } }}>
                    <TableCell align="center" sx={{ minWidth: 64 }}>順位</TableCell>
                    <TableCell sx={{ minWidth: 160 }}>ユーザー名</TableCell>
                    <TableCell
                      align="center"
                      sx={{ minWidth: isHeuristic ? 136 : 100, borderRight: '2px solid #d0d7de' }}
                    >
                      {isHeuristic ? '総合得点' : '得点'}
                      {isHeuristic ? (
                        <Typography variant="caption" sx={{ display: 'block', color: '#57606a', fontWeight: 400 }}>
                          {scoreMode === 'absolute_max' ? '絶対スコア' : '相対スコア'}
                        </Typography>
                      ) : (
                        maxScore !== null && (
                          <Typography variant="caption" sx={{ display: 'block', color: '#57606a', fontWeight: 400 }}>
                          {isHeuristic
                            ? `提出 ${problemStats[prob.id]?.totalSubs ?? 0}回`
                            : `${formatNumber(prob.score)}点`}
                        </Typography>
                        )
                      )}
                    </TableCell>
                    {problems.map((prob) => (
                      <TableCell
                        key={prob.id}
                        align="center"
                        sx={{ minWidth: isHeuristic ? 148 : 96 }}
                      >
                        <Tooltip title={prob.title} arrow>
                          <Typography
                            component={Link}
                            to={`/contests/${selectedId}/tasks/${prob.id}`}
                            variant="caption"
                            sx={{
                              fontWeight: 700,
                              color: '#0969da',
                              fontFamily: 'monospace',
                              fontSize: '0.82rem',
                              textDecoration: 'none',
                              '&:hover': { textDecoration: 'underline' },
                            }}
                          >
                            {prob.id}
                          </Typography>
                        </Tooltip>
                        <Typography variant="caption" display="block" sx={{ color: '#57606a', fontWeight: 400 }}>
                          {isHeuristic
                            ? `提出 ${problemStats[prob.id]?.totalSubs ?? 0}回`
                            : `${formatNumber(prob.score)}点`}
                        </Typography>
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>

                <TableBody>
                  {filteredRankings.map((entry) => (
                    <TableRow key={`${mode}-${entry.rank}-${entry.username}`} hover>
                      <TableCell align="center" sx={{ fontFamily: 'monospace', fontWeight: 700, py: 1.1 }}>
                        {entry.rank}
                      </TableCell>

                      <TableCell sx={{ py: 1.1 }}>
                        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                          <Typography variant="body2" sx={{ fontWeight: entry.rank <= 3 ? 700 : 500, color: '#24292f' }}>
                            {entry.username}
                          </Typography>
                          {mode === 'upsolve' && entry.joined_after_end && (
                            <Box
                              component="span"
                              sx={{
                                px: 0.6,
                                py: 0.05,
                                borderRadius: 0.75,
                                bgcolor: '#ddf4ff',
                                color: '#0969da',
                                fontSize: '0.68rem',
                                fontWeight: 600,
                              }}
                            >
                              終了後参加
                            </Box>
                          )}
                        </Box>
                      </TableCell>

                      <TableCell align="center" sx={{ borderRight: '2px solid #d0d7de', py: 1.1 }}>
                        <Tooltip
                          title={entry.last_ac ? `最終採用提出: ${formatDateTime(entry.last_ac)}` : '有効提出なし'}
                          arrow
                        >
                          <Box>
                            <Typography variant="body2" sx={{ fontWeight: 700, color: '#0969da', fontFamily: 'monospace' }}>
                              {formatNumber(entry.score)}
                            </Typography>
                            <Typography
                              variant="caption"
                              sx={{ display: 'block', color: '#57606a', fontFamily: 'monospace', lineHeight: 1.2 }}
                            >
                              {formatElapsed(meta?.start_time, entry.last_ac, mode === 'upsolve' && entry.joined_after_end)}
                            </Typography>
                          </Box>
                        </Tooltip>
                      </TableCell>

                      {problems.map((prob) => {
                        const ac = entry.solved?.[prob.id];
                        return (
                          <TableCell key={prob.id} align="center" sx={{ py: 1.1 }}>
                            {ac ? (
                              <Tooltip
                                title={
                                  isHeuristic
                                    ? renderHeuristicTooltip(prob.id, ac, scoreMode)
                                    : `${ac.is_upsolve ? '[終了後AC] ' : '[時間内AC] '}${formatDateTime(ac.ac_time)}`
                                }
                                arrow
                              >
                                <Box>
                                  <Typography
                                    variant="body2"
                                    sx={{
                                      fontWeight: 700,
                                      fontFamily: 'monospace',
                                      color: ac.is_upsolve ? '#0969da' : '#1a7f37',
                                      lineHeight: 1.3,
                                    }}
                                  >
                                    {formatNumber(ac.score)}
                                  </Typography>
                                  {isHeuristic && ac.raw_score !== undefined && scoreMode !== 'absolute_max' && (
                                    <Typography
                                      variant="caption"
                                      sx={{ display: 'block', color: '#24292f', fontFamily: 'monospace', fontSize: '0.72rem', lineHeight: 1.25 }}
                                    >
                                      score: {formatNumber(ac.raw_score)}
                                    </Typography>
                                  )}
                                  <Typography
                                    variant="caption"
                                    sx={{ display: 'block', color: '#57606a', fontFamily: 'monospace', fontSize: '0.72rem', lineHeight: 1.25 }}
                                  >
                                    {ac.is_upsolve
                                      ? `終了後 (${formatElapsed(meta?.start_time, ac.ac_time, true)})`
                                      : formatElapsed(meta?.start_time, ac.ac_time, false)}
                                    {isHeuristic && ac.submission_count && ac.submission_count > 1
                                      ? ` · ${ac.submission_count}回`
                                      : ''}
                                  </Typography>
                                </Box>
                              </Tooltip>
                            ) : (
                              <Typography variant="body2" sx={{ color: '#8c959f' }}>
                                -
                              </Typography>
                            )}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}

                  {problems.length > 0 && (
                    <>
                      <TableRow sx={{ bgcolor: '#f6f8fa', borderTop: '2px solid #d0d7de' }}>
                        <TableCell
                          colSpan={3}
                          align="right"
                          sx={{ fontWeight: 700, fontSize: '0.8rem', borderRight: '2px solid #d0d7de', color: '#57606a' }}
                        >
                          {isHeuristic ? '有効提出者数 / 参加者数' : '正解者数 / 参加者数'}
                        </TableCell>
                        {problems.map((prob) => {
                          const solvedCount = problemStats[prob.id]?.count || 0;
                          const rate = totalParticipants > 0 ? Math.round((solvedCount / totalParticipants) * 100) : 0;
                          return (
                            <TableCell key={prob.id} align="center">
                              <Typography variant="caption" sx={{ fontWeight: 700, fontFamily: 'monospace', display: 'block' }}>
                                {solvedCount} / {totalParticipants}
                              </Typography>
                              <Typography variant="caption" sx={{ color: '#57606a', fontFamily: 'monospace' }}>
                                ({rate}%)
                              </Typography>
                            </TableCell>
                          );
                        })}
                      </TableRow>

                      {isHeuristic && (
                        <TableRow sx={{ bgcolor: '#f6f8fa' }}>
                          <TableCell
                            colSpan={3}
                            align="right"
                            sx={{ fontWeight: 700, fontSize: '0.8rem', borderRight: '2px solid #d0d7de', color: '#57606a' }}
                          >
                            最高得点 / 平均得点
                          </TableCell>
                          {problems.map((prob) => {
                            const st = problemStats[prob.id];
                            const avg = st && st.count > 0 ? Math.round(st.sumScore / st.count) : 0;
                            return (
                              <TableCell key={`${prob.id}-summary`} align="center">
                                {st && st.count > 0 ? (
                                  <>
                                    <Typography
                                      variant="caption"
                                      sx={{ fontWeight: 700, fontFamily: 'monospace', color: '#1a7f37', display: 'block' }}
                                    >
                                      最高: {formatNumber(st.maxScore)}
                                    </Typography>
                                    <Typography
                                      variant="caption"
                                      sx={{ color: '#57606a', fontFamily: 'monospace', display: 'block' }}
                                    >
                                      平均: {formatNumber(avg)}
                                    </Typography>
                                  </>
                                ) : (
                                  <Typography variant="caption" sx={{ color: '#8c959f' }}>
                                    -
                                  </Typography>
                                )}
                              </TableCell>
                            );
                          })}
                        </TableRow>
                      )}
                    </>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Box>
      </Paper>
    </Container>
  );
}