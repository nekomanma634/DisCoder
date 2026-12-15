import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Container,
  FormControl,
  MenuItem,
  Paper,
  Select,
  Tab,
  Tabs,
  Typography,
} from '@mui/material';
import { discoderApi, type ContestRankingBundle } from '../api/discoderApi';
import LoadingSpinner from '../components/LoadingSpinner';
import { ROUTES } from '../constants/routes';
import { COLORS, INLINE_LINK_SX } from '../constants/tokens';
import { computeProblemStats } from '../features/contests/logic';
import RankingHeader from '../features/contests/ranking/RankingHeader';
import RankingTable from '../features/contests/ranking/RankingTable';
import { useAsyncData } from '../hooks/useAsyncData';
import type { ContestMeta, RankingMode } from '../types/discoder';
import { getContestPhase } from '../utils/format';

const EMPTY_CONTESTS: ContestMeta[] = [];
const INITIAL_RANKING_BUNDLE: ContestRankingBundle = {
  rankingData: null,
  meta: null,
  errorMsg: null,
};

export default function ContestRanking() {
  const { contestId } = useParams();
  const navigate = useNavigate();

  const [selectedId, setSelectedId] = useState<string>(contestId || '');
  const [mode, setMode] = useState<RankingMode>('official');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (contestId) {
      setSelectedId(contestId);
      setMode('official');
    }
  }, [contestId]);

  const { data: contests, loading: loadingContests } = useAsyncData(
    async (signal) => {
      const list = await discoderApi.getContestsIndex({ cacheBust: true, signal });
      return [...list].sort(
        (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
      );
    },
    [],
    { initialData: EMPTY_CONTESTS }
  );

  useEffect(() => {
    if (!contestId && contests.length > 0) {
      setSelectedId(contests[0].id);
    }
  }, [contestId, contests]);

  const {
    data: bundle,
    loading: loadingRanking,
    refetch: refetchRanking,
  } = useAsyncData(
    (signal) => discoderApi.getContestRankingBundle(selectedId, signal),
    [selectedId],
    {
      initialData: INITIAL_RANKING_BUNDLE,
      enabled: Boolean(selectedId),
      initialLoading: false,
    }
  );

  const { rankingData, meta, errorMsg } = bundle;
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

  const problemStats = useMemo(
    () => computeProblemStats(problems, activeList),
    [problems, activeList]
  );

  const filteredRankings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter((entry) => entry.username.toLowerCase().includes(q));
  }, [activeList, searchQuery]);

  const handleContestChange = (newId: string) => {
    setSelectedId(newId);
    navigate(ROUTES.contestRanking(newId));
  };

  if (loadingContests && !selectedId) {
    return <LoadingSpinner size={26} mt={10} />;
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
            to={ROUTES.contestDetail(selectedId)}
            variant="caption"
            sx={INLINE_LINK_SX}
          >
            ← コンテストページへ戻る
          </Typography>
        </Box>

        {contests.length > 0 && (
          <FormControl size="small" sx={{ minWidth: 260, bgcolor: COLORS.bgSurface }}>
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
        sx={{
          borderRadius: 1.5,
          borderColor: COLORS.border,
          overflow: 'hidden',
          bgcolor: COLORS.bgSurface,
        }}
      >
        <RankingHeader
          selectedId={selectedId}
          metaTitle={meta?.title}
          phase={phase}
          isHeuristic={isHeuristic}
          scoreMode={scoreMode}
          updatedAt={rankingData?.updated_at}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          loading={loadingRanking}
          onRefresh={refetchRanking}
        />

        {/* 本番 / 終了後込み 切り替えタブ */}
        <Box
          sx={{
            px: 2,
            borderBottom: `1px solid ${COLORS.border}`,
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

          <Typography variant="caption" sx={{ color: COLORS.textSecondary, py: 1 }}>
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
            <LoadingSpinner size={26} py={6} />
          ) : errorMsg ? (
            <Alert severity="warning">
              {errorMsg} Discord で `/publish_contest contest:{selectedId}` を実行するか、次回の自動更新をお待ちください。
            </Alert>
          ) : totalParticipants === 0 ? (
            <Typography variant="body2" sx={{ py: 4, textAlign: 'center', color: COLORS.textSecondary }}>
              {mode === 'official'
                ? 'コンテスト時間内の参加者はまだいません。'
                : 'まだ参加者・提出者がいません。'}
            </Typography>
          ) : filteredRankings.length === 0 ? (
            <Typography variant="body2" sx={{ py: 4, textAlign: 'center', color: COLORS.textSecondary }}>
              「{searchQuery}」に一致する参加者は見つかりませんでした。
            </Typography>
          ) : (
            <RankingTable
              selectedId={selectedId}
              mode={mode}
              isHeuristic={isHeuristic}
              scoreMode={scoreMode}
              contestStartTime={meta?.start_time}
              maxScore={maxScore}
              problems={problems}
              rankings={filteredRankings}
              totalParticipants={totalParticipants}
              problemStats={problemStats}
            />
          )}
        </Box>
      </Paper>
    </Container>
  );
}