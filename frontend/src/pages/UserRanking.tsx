import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Container,
  Card,
  CardContent,
  Typography,
  Box,
  Button,
  Divider,
  Chip,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormControlLabel,
  Switch,
  Avatar,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Alert,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import RefreshIcon from '@mui/icons-material/Refresh';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import LoadingSpinner from '../components/LoadingSpinner';
import type { UserSummary, UsersIndexData } from '../types/discoder';
import { fetchPublicJson } from '../utils/fetch';
import { formatDateTimeJp } from '../utils/format';

export type { UserSummary };

type SortKey = 'rating' | 'max_rating' | 'total_ac' | 'rated_matches';

const RANK_BADGES: Record<number, string> = {
  1: '🥇 1',
  2: '🥈 2',
  3: '🥉 3',
};

const RANK_ROW_BG: Record<number, string> = {
  1: 'rgba(255, 215, 0, 0.10)',
  2: 'rgba(192, 192, 192, 0.12)',
  3: 'rgba(205, 127, 50, 0.08)',
};

const ROLE_CHIP_CONFIG: Record<string, { label: string; color: 'error' | 'warning' }> = {
  admin: { label: 'Admin', color: 'error' },
  staff: { label: 'Staff', color: 'warning' },
};

function getRankBadge(rank: number): string {
  return RANK_BADGES[rank] ?? String(rank);
}

function getRowBgColor(rank: number): string | undefined {
  return RANK_ROW_BG[rank];
}

function buildRankedUsers(
  rawUsers: UserSummary[],
  sortKey: SortKey,
  showUnrated: boolean,
  searchQuery: string
): { user: UserSummary; rank: number }[] {
  const users = [...rawUsers];
  const isRatingSort = sortKey === 'rating' || sortKey === 'max_rating';

  users.sort((a, b) => {
    // Unrated を下位に配置（現在レート・最高レート順のとき）
    if (isRatingSort) {
      const aRated = a.rated_matches > 0 ? 1 : 0;
      const bRated = b.rated_matches > 0 ? 1 : 0;
      if (aRated !== bRated) return bRated - aRated;
    }

    const diff = b[sortKey] - a[sortKey];
    if (diff !== 0) return diff;
    if (b.rating !== a.rating) return b.rating - a.rating;
    if (b.total_ac !== a.total_ac) return b.total_ac - a.total_ac;
    return a.display_name.localeCompare(b.display_name);
  });

  // 同スコアは同順位として番号付け
  const withRank: { user: UserSummary; rank: number }[] = [];
  for (let idx = 0; idx < users.length; idx++) {
    const u = users[idx];
    let rank = idx + 1;
    if (idx > 0) {
      const prev = users[idx - 1];
      const sameValue = prev[sortKey] === u[sortKey];
      const sameRated = !isRatingSort || (prev.rated_matches > 0) === (u.rated_matches > 0);
      if (sameValue && sameRated) {
        rank = withRank[idx - 1].rank;
      }
    }
    withRank.push({ user: u, rank });
  }

  const q = searchQuery.trim().toLowerCase();
  return withRank.filter(({ user }) => {
    if (!showUnrated && user.rated_matches === 0) return false;
    if (!q) return true;
    return (
      user.display_name.toLowerCase().includes(q) ||
      user.username.toLowerCase().includes(q) ||
      user.discord_id.includes(q)
    );
  });
}

export default function UserRanking() {
  const [data, setData] = useState<UsersIndexData | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [sortKey, setSortKey] = useState<SortKey>('rating');
  const [showUnrated, setShowUnrated] = useState(true);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);

    try {
      const json = await fetchPublicJson<UsersIndexData>('users/index.json', {
        cacheBust: true,
        notFoundMessage: 'ユーザーランキングデータ (users/index.json) が見つかりません。',
      });
      setData(json);
    } catch (err) {
      setData(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'ユーザーランキングの読み込みに失敗しました。'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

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
              <TextField
                size="small"
                placeholder="ユーザー名で検索"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchIcon fontSize="small" color="action" />
                      </InputAdornment>
                    ),
                  },
                }}
              />

              <FormControl size="small" sx={{ minWidth: 150 }}>
                <InputLabel id="user-sort-label">並び順</InputLabel>
                <Select
                  labelId="user-sort-label"
                  value={sortKey}
                  label="並び順"
                  onChange={(e) => setSortKey(e.target.value as SortKey)}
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
                  <TableHead sx={{ bgcolor: '#f8f9fa' }}>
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
                      const roleChip = ROLE_CHIP_CONFIG[user.role];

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
                              to={`/users/${user.discord_id}`}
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
                                  {roleChip && (
                                    <Chip
                                      label={roleChip.label}
                                      size="small"
                                      color={roleChip.color}
                                      variant="outlined"
                                      sx={{ height: 18, fontSize: '0.68rem' }}
                                    />
                                  )}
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