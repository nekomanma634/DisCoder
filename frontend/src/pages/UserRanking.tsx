import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Container,
  Divider,
  FormControl,
  FormControlLabel,
  InputLabel,
  MenuItem,
  Paper,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import RefreshIcon from '@mui/icons-material/Refresh';
import { discoderApi } from '../api/discoderApi';
import LoadingSpinner from '../components/LoadingSpinner';
import RoleBadge from '../components/RoleBadge';
import SearchField from '../components/SearchField';
import { ROUTES } from '../constants/routes';
import { COLORS } from '../constants/tokens';
import {
  buildRankedUsers,
  getRankBadge,
  getRowBgColor,
  type UserSortKey,
} from '../features/users/logic';
import { useAsyncData } from '../hooks/useAsyncData';
import type { UserSummary, UsersIndexData } from '../types/discoder';
import { formatDateTimeJp } from '../utils/format';

export type { UserSummary };

export default function UserRanking() {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<UserSortKey>('rating');
  const [showUnrated, setShowUnrated] = useState(true);

  const {
    data,
    loading,
    error: errorMsg,
    refetch: fetchUsers,
  } = useAsyncData<UsersIndexData | null>(
    (signal) => discoderApi.getUsersIndex(signal),
    [],
    {
      initialData: null,
      resetOnError: true,
      defaultErrorMessage: 'ユーザーランキングの読み込みに失敗しました。',
    }
  );

  const rankedUsers = useMemo(
    () => buildRankedUsers(data?.users ?? [], sortKey, showUnrated, searchQuery),
    [data, sortKey, showUnrated, searchQuery]
  );

  const totalUsers = data?.users.length ?? 0;
  const ratedUsersCount = useMemo(
    () => (data?.users ?? []).filter((u) => u.rated_matches > 0).length,
    [data]
  );

  return (
    <Container maxWidth="lg">
      {/* ヘッダーカード */}
      <Card elevation={2} sx={{ mb: 3 }}>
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
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
                <EmojiEventsIcon sx={{ color: '#F1C40F', fontSize: 30 }} />
                <Typography variant="h5" sx={{ fontWeight: 'bold' }}>
                  ユーザーランキング
                </Typography>
              </Box>
              <Typography variant="body2" color="text.secondary">
                登録ユーザー: {totalUsers} 名（Rated: {ratedUsersCount} 名）
                {data?.updated_at && ` ／ 最終更新: ${formatDateTimeJp(data.updated_at)}`}
              </Typography>
            </Box>

            <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'center', flexWrap: 'wrap' }}>
              <SearchField
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="ユーザー名で検索"
              />

              <FormControl size="small" sx={{ minWidth: 150 }}>
                <InputLabel id="user-sort-label">並び順</InputLabel>
                <Select
                  labelId="user-sort-label"
                  value={sortKey}
                  label="並び順"
                  onChange={(e) => setSortKey(e.target.value as UserSortKey)}
                >
                  <MenuItem value="rating">レーティング順</MenuItem>
                  <MenuItem value="max_rating">最高レート順</MenuItem>
                  <MenuItem value="total_ac">累計AC数順</MenuItem>
                  <MenuItem value="rated_matches">参加回数順</MenuItem>
                </Select>
              </FormControl>

              <FormControlLabel
                control={
                  <Switch
                    size="small"
                    checked={showUnrated}
                    onChange={(e) => setShowUnrated(e.target.checked)}
                  />
                }
                label={<Typography variant="body2">Unrated表示</Typography>}
                sx={{ ml: 0 }}
              />

              <Button
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={fetchUsers}
                disabled={loading}
              >
                更新
              </Button>
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* ランキングテーブル */}
      <Card elevation={2}>
        <CardContent sx={{ p: 3 }}>
          {loading ? (
            <LoadingSpinner py={6} />
          ) : errorMsg ? (
            <Alert severity="warning">
              {errorMsg} Discord で `/recalc_ratings` を実行してユーザーデータを出力してください。
            </Alert>
          ) : totalUsers === 0 ? (
            <Typography variant="body1" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
              まだ登録されているユーザーがいません。Discord で `/register` から登録できます。
            </Typography>
          ) : rankedUsers.length === 0 ? (
            <Typography variant="body1" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
              条件に一致するユーザーは見つかりませんでした。
            </Typography>
          ) : (
            <>
              <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto' }}>
                <Table>
                  <TableHead sx={{ bgcolor: COLORS.bgTableHeadLegacy }}>
                    <TableRow>
                      <TableCell align="center" sx={{ width: 80, fontWeight: 'bold' }}>
                        順位
                      </TableCell>
                      <TableCell sx={{ minWidth: 220, fontWeight: 'bold' }}>ユーザー</TableCell>
                      <TableCell align="right" sx={{ width: 130, fontWeight: 'bold' }}>
                        レーティング
                      </TableCell>
                      <TableCell align="right" sx={{ width: 120, fontWeight: 'bold' }}>
                        最高レート
                      </TableCell>
                      <TableCell align="right" sx={{ width: 110, fontWeight: 'bold' }}>
                        参加回数
                      </TableCell>
                      <TableCell align="right" sx={{ width: 110, fontWeight: 'bold' }}>
                        累計AC
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rankedUsers.map(({ user, rank }) => {
                      const isRated = user.rated_matches > 0;
                      const displayRank =
                        isRated || sortKey === 'total_ac' || sortKey === 'rated_matches';

                      return (
                        <TableRow
                          key={user.discord_id}
                          hover
                          sx={{ bgcolor: displayRank ? getRowBgColor(rank) : undefined }}
                        >
                          <TableCell align="center" sx={{ fontWeight: 'bold', fontSize: '0.95rem' }}>
                            {displayRank ? getRankBadge(rank) : '-'}
                          </TableCell>

                          <TableCell>
                            <Box
                              component={Link}
                              to={ROUTES.userProfile(user.discord_id)}
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1.5,
                                textDecoration: 'none',
                                color: 'inherit',
                                '&:hover .user-display-name': { textDecoration: 'underline' },
                              }}
                            >
                              <Avatar
                                src={user.avatar_url || undefined}
                                alt={user.display_name}
                                sx={{
                                  width: 36,
                                  height: 36,
                                  border: `2px solid ${user.color_hex || '#808080'}`,
                                }}
                              >
                                {user.display_name.slice(0, 1).toUpperCase()}
                              </Avatar>
                              <Box>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                                  <Typography
                                    className="user-display-name"
                                    variant="subtitle2"
                                    sx={{
                                      color: isRated ? user.color_hex : 'text.primary',
                                      fontWeight: 'bold',
                                    }}
                                  >
                                    {user.display_name}
                                  </Typography>
                                  <RoleBadge role={user.role} variant="chip" />
                                </Box>
                                <Typography variant="caption" color="text.secondary">
                                  @{user.username}
                                </Typography>
                              </Box>
                            </Box>
                          </TableCell>

                          <TableCell align="right">
                            {isRated ? (
                              <Box sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75 }}>
                                <Typography
                                  variant="body1"
                                  sx={{
                                    color: user.color_hex,
                                    fontFamily: 'monospace',
                                    fontWeight: 'bold',
                                  }}
                                >
                                  {user.rating}
                                </Typography>
                                <Chip
                                  label={user.color}
                                  size="small"
                                  sx={{
                                    height: 20,
                                    fontSize: '0.7rem',
                                    bgcolor: user.color_hex,
                                    color: '#fff',
                                    fontWeight: 'bold',
                                  }}
                                />
                              </Box>
                            ) : (
                              <Chip label="Unrated" size="small" variant="outlined" />
                            )}
                          </TableCell>

                          <TableCell
                            align="right"
                            sx={{ fontFamily: 'monospace', color: 'text.secondary' }}
                          >
                            {isRated ? user.max_rating : '-'}
                          </TableCell>

                          <TableCell align="right" sx={{ fontFamily: 'monospace' }}>
                            {user.rated_matches}
                          </TableCell>

                          <TableCell
                            align="right"
                            sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}
                          >
                            {user.total_ac}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>

              <Divider sx={{ my: 2 }} />
              <Typography variant="caption" color="text.secondary">
                ※ ユーザー名をクリックすると、レーティング推移グラフとコンテスト参加履歴を確認できます。各コンテスト別の順位表はコンテスト詳細ページから閲覧できます。
              </Typography>
            </>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}