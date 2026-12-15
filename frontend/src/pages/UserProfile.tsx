import { Link, useParams } from 'react-router-dom';
import { Alert, Box, Container, Typography } from '@mui/material';
import { discoderApi } from '../api/discoderApi';
import LoadingSpinner from '../components/LoadingSpinner';
import Panel from '../components/Panel';
import { ROUTES } from '../constants/routes';
import { COLORS, INLINE_LINK_SX } from '../constants/tokens';
import ProfileSummaryCard from '../features/users/ProfileSummaryCard';
import RatingChart from '../features/users/RatingChart';
import RatingHistoryTable from '../features/users/RatingHistoryTable';
import { useAsyncData } from '../hooks/useAsyncData';
import type { UserDetail } from '../types/discoder';

export default function UserProfile() {
  const { discordId } = useParams();
  const safeDiscordId = discordId ?? '';

  const {
    data: user,
    loading,
    error: errorMsg,
  } = useAsyncData<UserDetail | null>(
    (signal) => discoderApi.getUserDetail(safeDiscordId, signal),
    [safeDiscordId],
    {
      initialData: null,
      enabled: Boolean(discordId),
      resetOnError: true,
      defaultErrorMessage: '読み込みに失敗しました。',
    }
  );

  if (loading) {
    return <LoadingSpinner size={26} mt={10} />;
  }

  if (errorMsg || !user) {
    return (
      <Container maxWidth="lg" sx={{ py: 1 }}>
        <Box sx={{ mb: 2 }}>
          <Typography component={Link} to={ROUTES.ranking} variant="body2" sx={INLINE_LINK_SX}>
            ← ランキングへ戻る
          </Typography>
        </Box>
        <Alert severity="warning">{errorMsg || 'ユーザーデータが見つかりません。'}</Alert>
      </Container>
    );
  }

  const history = user.history || [];
  const historyDesc = [...history].reverse();
  const latestItem = history.length > 0 ? history[history.length - 1] : null;

  return (
    <Container maxWidth="lg" sx={{ py: 1 }}>
      <Box sx={{ mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography component={Link} to={ROUTES.ranking} variant="caption" sx={INLINE_LINK_SX}>
          ランキング
        </Typography>
        <Typography variant="caption" sx={{ color: COLORS.textMuted }}>
          /
        </Typography>
        <Typography variant="caption" sx={{ color: COLORS.textSecondary, fontFamily: 'monospace' }}>
          {user.username}
        </Typography>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '300px minmax(0, 1fr)' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <ProfileSummaryCard user={user} latestItem={latestItem} />
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Panel
            title="レーティング推移"
            action={
              <Typography variant="caption" sx={{ color: COLORS.textSecondary }}>
                点にカーソルを合わせると詳細表示
              </Typography>
            }
          >
            <Box sx={{ p: 2 }}>
              <RatingChart history={history} maxRating={user.max_rating} />
            </Box>
          </Panel>

          <RatingHistoryTable historyDesc={historyDesc} />
        </Box>
      </Box>
    </Container>
  );
}