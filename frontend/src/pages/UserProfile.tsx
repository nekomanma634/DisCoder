import { Link, useParams } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  Container,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { discoderApi } from '../api/discoderApi';
import LoadingSpinner from '../components/LoadingSpinner';
import Panel from '../components/Panel';
import RoleBadge from '../components/RoleBadge';
import { getNextTierInfo, getTierByRating } from '../constants/rating';
import { ROUTES } from '../constants/routes';
import { COLORS, INLINE_LINK_SX } from '../constants/tokens';
import RatingChart from '../features/users/RatingChart';
import { useAsyncData } from '../hooks/useAsyncData';
import type { UserDetail } from '../types/discoder';
import { formatDateYmd } from '../utils/format';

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

  const isRated = user.rated_matches > 0;
  const history = user.history || [];
  const historyDesc = [...history].reverse();
  const latestItem = history.length > 0 ? history[history.length - 1] : null;
  const maxTier = getTierByRating(user.max_rating);
  const nextTier = isRated ? getNextTierInfo(user.rating) : null;

  return (
    <Container maxWidth="lg" sx={{ py: 1 }}>
      {/* パンくず・戻りリンク */}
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

      {/* 2カラム本体（左：プロフィール＆基本情報 / 右：グラフ＆履歴） */}
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '300px minmax(0, 1fr)' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        {/* 左カラム：プロフィール情報 */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <Panel>
            {/* アイコン＋名前 */}
            <Box sx={{ p: 2.5, display: 'flex', alignItems: 'center', gap: 2 }}>
              <Avatar
                src={user.avatar_url || undefined}
                alt={user.display_name}
                sx={{
                  width: 64,
                  height: 64,
                  border: `2px solid ${isRated ? user.color_hex : COLORS.border}`,
                  fontSize: '1.5rem',
                  flexShrink: 0,
                }}
              >
                {user.display_name.slice(0, 1).toUpperCase()}
              </Avatar>

              <Box sx={{ minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                  <Typography
                    variant="h6"
                    noWrap
                    sx={{
                      fontWeight: 700,
                      color: isRated ? user.color_hex : COLORS.textPrimary,
                      lineHeight: 1.3,
                    }}
                  >
                    {user.display_name}
                  </Typography>
                  <RoleBadge role={user.role} variant="tag" />
                </Box>
                <Typography variant="caption" sx={{ color: COLORS.textSecondary, display: 'block' }} noWrap>
                  @{user.username}
                </Typography>
              </Box>
            </Box>

            {/* Key-Value 基本情報テーブル */}
            <TableContainer sx={{ borderTop: `1px solid ${COLORS.border}` }}>
              <Table size="small">
                <TableBody
                  sx={{
                    '& td, & th': { py: 1.05, px: 2, borderColor: COLORS.borderSubtle, fontSize: '0.84rem' },
                    '& tr:last-child td, & tr:last-child th': { borderBottom: 0 },
                  }}
                >
                  <TableRow>
                    <TableCell component="th" sx={{ color: COLORS.textSecondary, width: '44%' }}>
                      レーティング
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                      {isRated ? (
                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'baseline', gap: 0.75 }}>
                          <span style={{ color: user.color_hex, fontSize: '1.05rem' }}>{user.rating}</span>
                          {latestItem && (
                            <span
                              style={{
                                fontSize: '0.75rem',
                                color: latestItem.diff >= 0 ? COLORS.success : COLORS.danger,
                              }}
                            >
                              ({latestItem.diff >= 0 ? '+' : ''}
                              {latestItem.diff})
                            </span>
                          )}
                        </Box>
                      ) : (
                        <span style={{ color: COLORS.textMuted }}>Unrated</span>
                      )}
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                      最高レート
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                      {isRated ? (
                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                          <span style={{ color: maxTier.color }}>{user.max_rating}</span>
                          <Typography variant="caption" sx={{ color: COLORS.textSecondary, fontFamily: 'sans-serif' }}>
                            ({maxTier.name})
                          </Typography>
                        </Box>
                      ) : (
                        <span style={{ color: COLORS.textMuted }}>-</span>
                      )}
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                      ランク
                    </TableCell>
                    <TableCell align="right">
                      <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                        <Box
                          sx={{
                            width: 9,
                            height: 9,
                            borderRadius: '50%',
                            bgcolor: user.color_hex || '#808080',
                          }}
                        />
                        <Typography
                          variant="body2"
                          sx={{
                            fontWeight: 600,
                            color: isRated ? user.color_hex : COLORS.textSecondary,
                            fontSize: '0.84rem',
                          }}
                        >
                          {user.color}
                        </Typography>
                      </Box>
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                      参加回数
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 600, color: COLORS.textPrimary }}>
                      {user.rated_matches}
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                      累計 AC
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700, color: COLORS.success }}>
                      {user.total_ac}
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: COLORS.textSecondary }}>
                      登録日
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', color: COLORS.textSecondary }}>
                      {formatDateYmd(user.registered_at)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>

            {/* 次の色までの進捗バー */}
            {nextTier && (
              <Box sx={{ px: 2, py: 1.5, bgcolor: COLORS.bgSubtle, borderTop: `1px solid ${COLORS.border}` }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
                  <Typography variant="caption" sx={{ color: COLORS.textSecondary }}>
                    次の色:{' '}
                    <span style={{ color: nextTier.nextColor, fontWeight: 700 }}>
                      {nextTier.nextName} ({nextTier.nextMin})
                    </span>
                  </Typography>
                  <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 600, color: COLORS.textPrimary }}>
                    あと {nextTier.remaining}
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={nextTier.progress}
                  sx={{
                    height: 6,
                    borderRadius: 1,
                    bgcolor: '#d8dee4',
                    '& .MuiLinearProgress-bar': {
                      borderRadius: 1,
                      bgcolor: user.color_hex,
                    },
                  }}
                />
              </Box>
            )}
          </Panel>
        </Box>

        {/* 右カラム：グラフとコンテスト参加履歴 */}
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

          <Panel
            title="コンテスト参加履歴"
            action={
              <Typography variant="caption" sx={{ fontFamily: 'monospace', color: COLORS.textSecondary }}>
                {historyDesc.length} 件
              </Typography>
            }
          >
            {historyDesc.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2.5, color: COLORS.textSecondary }}>
                参加済みのコンテスト履歴はありません。
              </Typography>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.78rem' } }}>
                      <TableCell sx={{ width: 105 }}>日付</TableCell>
                      <TableCell>コンテスト</TableCell>
                      <TableCell align="right" sx={{ width: 76 }}>順位</TableCell>
                      <TableCell align="right" sx={{ width: 68 }}>得点</TableCell>
                      <TableCell align="right" sx={{ width: 88 }}>Performance</TableCell>
                      <TableCell align="right" sx={{ width: 80 }}>Rating</TableCell>
                      <TableCell align="right" sx={{ width: 64 }}>差分</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {historyDesc.map((h) => (
                      <TableRow key={h.contest_id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={{ whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: '0.8rem', color: COLORS.textSecondary }}>
                          {formatDateYmd(h.rated_at)}
                        </TableCell>
                        <TableCell>
                          <Typography
                            component={Link}
                            to={ROUTES.contestRanking(h.contest_id)}
                            variant="body2"
                            sx={{ ...INLINE_LINK_SX, fontWeight: 500 }}
                          >
                            {h.contest_title}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textPrimary }}>
                          {h.rank} / {h.participants_count}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textPrimary }}>
                          {h.score}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            color: getTierByRating(h.performance).color,
                          }}
                        >
                          {h.performance}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            color: getTierByRating(h.new_rating).color,
                          }}
                        >
                          {h.new_rating}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            fontSize: '0.82rem',
                            color:
                              h.diff > 0
                                ? COLORS.success
                                : h.diff < 0
                                  ? COLORS.danger
                                  : COLORS.textSecondary,
                          }}
                        >
                          {h.diff > 0 ? `+${h.diff}` : h.diff}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Panel>
        </Box>
      </Box>
    </Container>
  );
}