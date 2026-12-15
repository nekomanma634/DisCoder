import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Container,
  Typography,
  Box,
  Avatar,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
} from '@mui/material';
import LoadingSpinner from '../components/LoadingSpinner';
import Panel from '../components/Panel';
import RatingChart from '../components/RatingChart';
import type { UserDetail } from '../types/discoder';
import { fetchPublicJson } from '../utils/fetch';
import { formatDateYmd, getNextTierInfo, getTierByRating } from '../utils/format';

export default function UserProfile() {
  const { discordId } = useParams();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!discordId) return;
    setLoading(true);
    setErrorMsg(null);

    fetchPublicJson<UserDetail>(`users/${discordId}.json`, {
      cacheBust: true,
      notFoundMessage: 'ユーザー情報が見つかりません。',
    })
      .then((data) => setUser(data))
      .catch((err) => {
        setUser(null);
        setErrorMsg(err instanceof Error ? err.message : '読み込みに失敗しました。');
      })
      .finally(() => setLoading(false));
  }, [discordId]);

  if (loading) {
    return <LoadingSpinner size={26} mt={10} />;
  }

  if (errorMsg || !user) {
    return (
      <Container maxWidth="lg" sx={{ py: 1 }}>
        <Box sx={{ mb: 2 }}>
          <Typography
            component={Link}
            to="/ranking"
            variant="body2"
            sx={{ color: '#0969da', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
          >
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
        <Typography
          component={Link}
          to="/ranking"
          variant="caption"
          sx={{ color: '#0969da', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
        >
          ランキング
        </Typography>
        <Typography variant="caption" sx={{ color: '#8c959f' }}>
          /
        </Typography>
        <Typography variant="caption" sx={{ color: '#57606a', fontFamily: 'monospace' }}>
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
                  border: `2px solid ${isRated ? user.color_hex : '#d0d7de'}`,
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
                      color: isRated ? user.color_hex : '#24292f',
                      lineHeight: 1.3,
                    }}
                  >
                    {user.display_name}
                  </Typography>
                  {(user.role === 'admin' || user.role === 'staff') && (
                    <Box
                      component="span"
                      sx={{
                        px: 0.7,
                        py: 0.05,
                        borderRadius: 0.75,
                        border: '1px solid',
                        borderColor: user.role === 'admin' ? '#cf222e' : '#9a6700',
                        color: user.role === 'admin' ? '#cf222e' : '#9a6700',
                        fontSize: '0.68rem',
                        fontWeight: 600,
                        lineHeight: 1.4,
                      }}
                    >
                      {user.role === 'admin' ? 'Admin' : 'Staff'}
                    </Box>
                  )}
                </Box>
                <Typography variant="caption" sx={{ color: '#57606a', display: 'block' }} noWrap>
                  @{user.username}
                </Typography>
              </Box>
            </Box>

            {/* Key-Value 基本情報テーブル */}
            <TableContainer sx={{ borderTop: '1px solid #d0d7de' }}>
              <Table size="small">
                <TableBody
                  sx={{
                    '& td, & th': { py: 1.05, px: 2, borderColor: '#eaeef2', fontSize: '0.84rem' },
                    '& tr:last-child td, & tr:last-child th': { borderBottom: 0 },
                  }}
                >
                  <TableRow>
                    <TableCell component="th" sx={{ color: '#57606a', width: '44%' }}>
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
                                color: latestItem.diff >= 0 ? '#1a7f37' : '#cf222e',
                              }}
                            >
                              ({latestItem.diff >= 0 ? '+' : ''}
                              {latestItem.diff})
                            </span>
                          )}
                        </Box>
                      ) : (
                        <span style={{ color: '#8c959f' }}>Unrated</span>
                      )}
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: '#57606a' }}>
                      最高レート
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                      {isRated ? (
                        <Box component="span" sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                          <span style={{ color: maxTier.color }}>{user.max_rating}</span>
                          <Typography variant="caption" sx={{ color: '#57606a', fontFamily: 'sans-serif' }}>
                            ({maxTier.name})
                          </Typography>
                        </Box>
                      ) : (
                        <span style={{ color: '#8c959f' }}>-</span>
                      )}
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: '#57606a' }}>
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
                          sx={{ fontWeight: 600, color: isRated ? user.color_hex : '#57606a', fontSize: '0.84rem' }}
                        >
                          {user.color}
                        </Typography>
                      </Box>
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: '#57606a' }}>
                      参加回数
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 600, color: '#24292f' }}>
                      {user.rated_matches}
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: '#57606a' }}>
                      累計 AC
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700, color: '#1a7f37' }}>
                      {user.total_ac}
                    </TableCell>
                  </TableRow>

                  <TableRow>
                    <TableCell component="th" sx={{ color: '#57606a' }}>
                      登録日
                    </TableCell>
                    <TableCell align="right" sx={{ fontFamily: 'monospace', color: '#57606a' }}>
                      {formatDateYmd(user.registered_at)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>

            {/* 次の色までの進捗バー */}
            {nextTier && (
              <Box sx={{ px: 2, py: 1.5, bgcolor: '#f6f8fa', borderTop: '1px solid #d0d7de' }}>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
                  <Typography variant="caption" sx={{ color: '#57606a' }}>
                    次の色:{' '}
                    <span style={{ color: nextTier.nextColor, fontWeight: 700 }}>
                      {nextTier.nextName} ({nextTier.nextMin})
                    </span>
                  </Typography>
                  <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 600, color: '#24292f' }}>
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
              <Typography variant="caption" sx={{ color: '#57606a' }}>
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
              <Typography variant="caption" sx={{ fontFamily: 'monospace', color: '#57606a' }}>
                {historyDesc.length} 件
              </Typography>
            }
          >
            {historyDesc.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2.5, color: '#57606a' }}>
                参加済みのコンテスト履歴はありません。
              </Typography>
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ '& th': { color: '#57606a', fontWeight: 600, fontSize: '0.78rem' } }}>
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
                        <TableCell sx={{ whiteSpace: 'nowrap', fontFamily: 'monospace', fontSize: '0.8rem', color: '#57606a' }}>
                          {formatDateYmd(h.rated_at)}
                        </TableCell>
                        <TableCell>
                          <Typography
                            component={Link}
                            to={`/contests/${h.contest_id}/ranking`}
                            variant="body2"
                            sx={{
                              color: '#0969da',
                              fontWeight: 500,
                              textDecoration: 'none',
                              '&:hover': { textDecoration: 'underline' },
                            }}
                          >
                            {h.contest_title}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: '#24292f' }}>
                          {h.rank} / {h.participants_count}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: '#24292f' }}>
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
                            color: h.diff > 0 ? '#1a7f37' : h.diff < 0 ? '#cf222e' : '#57606a',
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