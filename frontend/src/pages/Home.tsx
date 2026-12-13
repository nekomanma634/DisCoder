import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Container,
  Paper,
  Typography,
  Box,
  Button,
  CircularProgress,
  Avatar,
  IconButton,
  Tooltip,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import type { UserSummary } from './UserRanking';
import CloseIcon from '@mui/icons-material/Close';

interface ContestSummary {
  id: string;
  title: string;
  start_time: string;
  end_time: string;
  problems?: { id: string; title: string; score: number }[];
}

interface UsersIndexData {
  updated_at: string;
  users: UserSummary[];
}

type GuideKey = 'howto' | 'rating' | 'rules' | null;

const ANNOUNCEMENTS = [
  {
    id: 'ann-2',
    tag: '更新',
    title: 'レーティング計算とユーザープロフィールページを追加しました',
    date: '2026-12-13',
  },
  {
    id: 'ann-1',
    tag: '更新',
    title: 'ジャッジのメモリ使用量計測に対応しました',
    date: '2026-11-10',
  },
  {
    id: 'ann-0',
    tag: '告知',
    title: 'Discoder β版を公開しました',
    date: '2026-11-01',
  },
];

const DISCORD_COMMANDS = [
  { cmd: '/register', note: 'ユーザー登録' },
  { cmd: '/join_contest contest:<ID>', note: '参加登録' },
  { cmd: '/submit contest:<ID> problem:<ID>', note: '提出' },
];

// パネル共通の外枠（影なし・1pxボーダー・控えめなヘッダー帯）
function Panel({
  title,
  action,
  children,
}: {
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: 1.5,
        borderColor: '#d0d7de',
        overflow: 'hidden',
        bgcolor: '#ffffff',
      }}
    >
      <Box
        sx={{
          px: 2,
          py: 1.1,
          bgcolor: '#f6f8fa',
          borderBottom: '1px solid #d0d7de',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
        }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#24292f' }}>
          {title}
        </Typography>
        {action}
      </Box>
      {children}
    </Paper>
  );
}

const RATING_TIERS = [
  { name: 'Gray', range: '0 - 399', color: '#808080' },
  { name: 'Brown', range: '400 - 799', color: '#804000' },
  { name: 'Green', range: '800 - 1199', color: '#008000' },
  { name: 'Cyan', range: '1200 - 1599', color: '#00C0C0' },
  { name: 'Blue', range: '1600 - 1999', color: '#0000FF' },
  { name: 'Yellow', range: '2000 - 2399', color: '#C0C000' },
  { name: 'Orange', range: '2400 - 2799', color: '#FF8000' },
  { name: 'Red', range: '2800+', color: '#FF0000' },
];

const JUDGE_STATUSES = [
  { code: 'AC', color: '#1a7f37', bg: '#dafbe1', desc: '正解（すべてのテストケースを通過）' },
  { code: 'WA', color: '#9a6700', bg: '#fff8c5', desc: '不正解（出力が期待値と一致しない）' },
  { code: 'TLE', color: '#9a6700', bg: '#fff8c5', desc: '実行時間制限超過' },
  { code: 'RE', color: '#cf222e', bg: '#ffebe9', desc: '実行時エラーまたはメモリ制限超過' },
  { code: 'CE', color: '#57606a', bg: '#eaeef2', desc: 'コンパイルエラー' },
];

function InlineCode({ children }: { children: React.ReactNode }) {
  return (
    <Box
      component="code"
      sx={{
        px: 0.75,
        py: 0.15,
        mx: 0.25,
        borderRadius: 0.75,
        bgcolor: '#f6f8fa',
        border: '1px solid #d0d7de',
        fontFamily: 'monospace',
        fontSize: '0.82em',
        color: '#24292f',
      }}
    >
      {children}
    </Box>
  );
}

function formatStartTime(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}`;
}

function formatDuration(startIso: string, endIso: string): string {
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (isNaN(s) || isNaN(e) || e <= s) return '-';
  const mins = Math.round((e - s) / 60000);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getPhase(startIso: string, endIso: string): 'active' | 'upcoming' | 'ended' {
  const now = Date.now();
  const s = new Date(startIso).getTime();
  const e = new Date(endIso).getTime();
  if (isNaN(s) || isNaN(e)) return 'upcoming';
  if (now < s) return 'upcoming';
  if (now <= e) return 'active';
  return 'ended';
}

export default function Home() {
  const [contests, setContests] = useState<ContestSummary[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [openGuide, setOpenGuide] = useState<GuideKey>(null);

  useEffect(() => {
    const baseUrl = import.meta.env.BASE_URL;
    const cacheBust = `?t=${Date.now()}`;

    const fetchContests = fetch(`${baseUrl}contests/index.json${cacheBust}`)
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || ct.includes('text/html')) return [];
        return res.json() as Promise<ContestSummary[]>;
      })
      .then((list) => (Array.isArray(list) ? list : []))
      .catch(() => []);

    const fetchUsers = fetch(`${baseUrl}users/index.json${cacheBust}`)
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || ct.includes('text/html')) return [];
        return res.json() as Promise<UsersIndexData>;
      })
      .then((data) => (Array.isArray(data) ? [] : data.users || []))
      .catch(() => []);

    Promise.all([fetchContests, fetchUsers])
      .then(([contestList, userList]) => {
        setContests(contestList);
        setUsers(userList);
      })
      .finally(() => setLoading(false));
  }, []);

  const { activeOrUpcoming, recentEnded } = useMemo(() => {
    const upcoming: ContestSummary[] = [];
    const ended: ContestSummary[] = [];

    for (const c of contests) {
      if (getPhase(c.start_time, c.end_time) === 'ended') {
        ended.push(c);
      } else {
        upcoming.push(c);
      }
    }

    upcoming.sort((a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime());
    ended.sort((a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime());

    return {
      activeOrUpcoming: upcoming,
      recentEnded: ended.slice(0, 6),
    };
  }, [contests]);

  const topUsers = useMemo(() => {
    return [...users]
      .sort((a, b) => {
        const aRated = a.rated_matches > 0 ? 1 : 0;
        const bRated = b.rated_matches > 0 ? 1 : 0;
        if (aRated !== bRated) return bRated - aRated;
        if (b.rating !== a.rating) return b.rating - a.rating;
        return b.total_ac - a.total_ac;
      })
      .slice(0, 10);
  }, [users]);

  const handleCopy = (cmd: string) => {
    navigator.clipboard?.writeText(cmd).then(() => {
      setCopiedCmd(cmd);
      setTimeout(() => setCopiedCmd((prev) => (prev === cmd ? null : prev)), 1500);
    });
  };

  return (
    <Container maxWidth="lg" sx={{ py: 1 }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 2.2fr) minmax(0, 1fr)' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        {/* 左カラム：コンテスト・お知らせ */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* 開催中・予定のコンテスト */}
          <Panel
            title="開催中・予定のコンテスト"
            action={
              <Typography
                component={Link}
                to="/contests"
                variant="caption"
                sx={{ color: '#0969da', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
              >
                一覧を見る
              </Typography>
            }
          >
            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                <CircularProgress size={22} />
              </Box>
            ) : activeOrUpcoming.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2, color: '#57606a' }}>
                現在予定されているコンテストはありません。
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ '& th': { color: '#57606a', fontWeight: 600, fontSize: '0.78rem' } }}>
                      <TableCell sx={{ width: 145 }}>開始日時</TableCell>
                      <TableCell>コンテスト名</TableCell>
                      <TableCell align="right" sx={{ width: 70 }}>時間</TableCell>
                      <TableCell align="right" sx={{ width: 80 }}>順位表</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {activeOrUpcoming.map((c) => {
                      const phase = getPhase(c.start_time, c.end_time);
                      return (
                        <TableRow key={c.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'nowrap', color: '#57606a' }}>
                            {formatStartTime(c.start_time)}
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Box
                                component="span"
                                sx={{
                                  width: 8,
                                  height: 8,
                                  borderRadius: '50%',
                                  flexShrink: 0,
                                  bgcolor: phase === 'active' ? '#cf222e' : '#0969da',
                                }}
                              />
                              <Typography
                                component={Link}
                                to={`/contests/${c.id}`}
                                variant="body2"
                                sx={{
                                  color: '#0969da',
                                  fontWeight: 600,
                                  textDecoration: 'none',
                                  '&:hover': { textDecoration: 'underline' },
                                }}
                              >
                                {c.title}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: '#57606a' }}>
                            {formatDuration(c.start_time, c.end_time)}
                          </TableCell>
                          <TableCell align="right">
                            <Typography
                              component={Link}
                              to={`/contests/${c.id}/ranking`}
                              variant="caption"
                              sx={{ color: '#57606a', textDecoration: 'none', '&:hover': { color: '#0969da', textDecoration: 'underline' } }}
                            >
                              順位表
                            </Typography>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Panel>

          {/* 終了したコンテスト */}
          <Panel
            title="終了したコンテスト"
            action={
              <Typography
                component={Link}
                to="/contests"
                variant="caption"
                sx={{ color: '#0969da', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
              >
                すべて見る
              </Typography>
            }
          >
            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                <CircularProgress size={22} />
              </Box>
            ) : recentEnded.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2, color: '#57606a' }}>
                終了したコンテストはまだありません。
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ '& th': { color: '#57606a', fontWeight: 600, fontSize: '0.78rem' } }}>
                      <TableCell sx={{ width: 145 }}>開始日時</TableCell>
                      <TableCell>コンテスト名</TableCell>
                      <TableCell align="right" sx={{ width: 70 }}>問題数</TableCell>
                      <TableCell align="right" sx={{ width: 80 }}>順位表</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {recentEnded.map((c) => (
                      <TableRow key={c.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'nowrap', color: '#57606a' }}>
                          {formatStartTime(c.start_time)}
                        </TableCell>
                        <TableCell>
                          <Typography
                            component={Link}
                            to={`/contests/${c.id}`}
                            variant="body2"
                            sx={{
                              color: '#0969da',
                              fontWeight: 500,
                              textDecoration: 'none',
                              '&:hover': { textDecoration: 'underline' },
                            }}
                          >
                            {c.title}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: '#57606a' }}>
                          {c.problems ? c.problems.length : '-'}
                        </TableCell>
                        <TableCell align="right">
                          <Typography
                            component={Link}
                            to={`/contests/${c.id}/ranking`}
                            variant="caption"
                            sx={{ color: '#57606a', textDecoration: 'none', '&:hover': { color: '#0969da', textDecoration: 'underline' } }}
                          >
                            順位表
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Panel>

          {/* お知らせ */}
          <Panel title="お知らせ">
            <Box>
              {ANNOUNCEMENTS.map((item, idx) => (
                <Box
                  key={item.id}
                  sx={{
                    px: 2,
                    py: 1.25,
                    display: 'flex',
                    alignItems: 'baseline',
                    gap: 1.5,
                    borderBottom: idx < ANNOUNCEMENTS.length - 1 ? '1px solid #eaeef2' : 'none',
                  }}
                >
                  <Typography
                    variant="caption"
                    sx={{ fontFamily: 'monospace', color: '#57606a', flexShrink: 0 }}
                  >
                    {item.date}
                  </Typography>
                  <Typography
                    variant="caption"
                    sx={{
                      px: 0.75,
                      py: 0.1,
                      borderRadius: 0.75,
                      border: '1px solid #d0d7de',
                      color: '#57606a',
                      fontSize: '0.7rem',
                      flexShrink: 0,
                    }}
                  >
                    {item.tag}
                  </Typography>
                  <Typography variant="body2" sx={{ color: '#24292f' }}>
                    {item.title}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Panel>
        </Box>

        {/* 右カラム：ランキング・コマンド・ドキュメント */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* レーティング上位 */}
          <Panel
            title="ランキング"
            action={
              <Typography
                component={Link}
                to="/ranking"
                variant="caption"
                sx={{ color: '#0969da', textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
              >
                すべて見る
              </Typography>
            }
          >
            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                <CircularProgress size={22} />
              </Box>
            ) : topUsers.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2, color: '#57606a' }}>
                データがありません。
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ '& th': { color: '#57606a', fontWeight: 600, fontSize: '0.75rem', py: 0.75 } }}>
                      <TableCell align="center" sx={{ width: 38 }}>#</TableCell>
                      <TableCell>ユーザー</TableCell>
                      <TableCell align="right" sx={{ width: 68 }}>Rating</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {topUsers.map((u, idx) => {
                      const isRated = u.rated_matches > 0;
                      return (
                        <TableRow key={u.discord_id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                          <TableCell align="center" sx={{ fontFamily: 'monospace', fontSize: '0.8rem', color: '#57606a', py: 0.85 }}>
                            {idx + 1}
                          </TableCell>
                          <TableCell sx={{ py: 0.85 }}>
                            <Box
                              component={Link}
                              to={`/users/${u.discord_id}`}
                              sx={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 1,
                                textDecoration: 'none',
                                '&:hover span': { textDecoration: 'underline' },
                              }}
                            >
                              <Avatar
                                src={u.avatar_url || undefined}
                                alt={u.display_name}
                                sx={{ width: 22, height: 22, fontSize: '0.7rem' }}
                              >
                                {u.display_name.slice(0, 1).toUpperCase()}
                              </Avatar>
                              <Typography
                                component="span"
                                variant="body2"
                                noWrap
                                sx={{
                                  fontWeight: 600,
                                  color: isRated ? u.color_hex : '#24292f',
                                  maxWidth: 160,
                                }}
                              >
                                {u.display_name}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell
                            align="right"
                            sx={{
                              fontFamily: 'monospace',
                              fontWeight: 700,
                              fontSize: '0.84rem',
                              color: isRated ? u.color_hex : '#8c959f',
                              py: 0.85,
                            }}
                          >
                            {isRated ? u.rating : '-'}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Panel>

          {/* Discord コマンド */}
          <Panel title="Discord コマンド">
            <Box sx={{ p: 1.75, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
              {DISCORD_COMMANDS.map((item) => {
                const isCopied = copiedCmd === item.cmd;
                return (
                  <Box key={item.cmd}>
                    <Typography variant="caption" sx={{ color: '#57606a', display: 'block', mb: 0.25 }}>
                      {item.note}
                    </Typography>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        bgcolor: '#f6f8fa',
                        border: '1px solid #d0d7de',
                        borderRadius: 1,
                        pl: 1,
                        pr: 0.5,
                        py: 0.25,
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{
                          fontFamily: 'monospace',
                          color: '#24292f',
                          overflowX: 'auto',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.cmd}
                      </Typography>
                      <Tooltip title={isCopied ? 'コピー済み' : 'コピー'} arrow>
                        <IconButton size="small" onClick={() => handleCopy(item.cmd)} sx={{ p: 0.4, ml: 0.5 }}>
                          {isCopied ? (
                            <CheckIcon sx={{ fontSize: 14, color: '#1a7f37' }} />
                          ) : (
                            <ContentCopyIcon sx={{ fontSize: 14, color: '#57606a' }} />
                          )}
                        </IconButton>
                      </Tooltip>
                    </Box>
                  </Box>
                );
              })}
            </Box>
          </Panel>

          {/* ドキュメント */}
          <Panel title="ドキュメント">
            <Box sx={{ py: 0.75 }}>
              {[
                { key: 'howto' as const, label: '参加・提出の手順' },
                { key: 'rating' as const, label: 'レーティング仕様' },
                { key: 'rules' as const, label: 'ジャッジ・提出ルール' },
              ].map((link, idx, arr) => (
                <Box
                  key={link.key}
                  onClick={() => setOpenGuide(link.key)}
                  sx={{
                    px: 2,
                    py: 1,
                    cursor: 'pointer',
                    borderBottom: idx < arr.length - 1 ? '1px solid #eaeef2' : 'none',
                    '&:hover': { bgcolor: '#f6f8fa' },
                  }}
                >
                  <Typography variant="body2" sx={{ color: '#0969da' }}>
                    {link.label}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Panel>
        </Box>
      </Box>

      {/* ドキュメントモーダル */}
      <Dialog
        open={openGuide !== null}
        onClose={() => setOpenGuide(null)}
        maxWidth="sm"
        fullWidth
        PaperProps={{
          elevation: 0,
          sx: {
            borderRadius: 1.5,
            border: '1px solid #d0d7de',
            overflow: 'hidden',
          },
        }}
      >
        <DialogTitle
          sx={{
            px: 2.5,
            py: 1.5,
            bgcolor: '#f6f8fa',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#24292f' }}>
            {openGuide === 'howto' && '参加・提出の手順'}
            {openGuide === 'rating' && 'レーティング仕様'}
            {openGuide === 'rules' && 'ジャッジ・提出ルール'}
          </Typography>
          <IconButton size="small" onClick={() => setOpenGuide(null)} aria-label="閉じる">
            <CloseIcon sx={{ fontSize: 18, color: '#57606a' }} />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ px: 2.5, py: 2.5, borderColor: '#d0d7de' }}>
          {openGuide === 'howto' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {[
                {
                  step: '1',
                  title: 'アカウント登録',
                  body: (
                    <>
                      Discord サーバー上で <InlineCode>/register</InlineCode> を実行します。初回のみ必要です。
                    </>
                  ),
                },
                {
                  step: '2',
                  title: 'コンテストへエントリー',
                  body: (
                    <>
                      参加するコンテスト ID を指定して <InlineCode>/join_contest</InlineCode> を実行します。開始前でも登録できます。
                    </>
                  ),
                },
                {
                  step: '3',
                  title: '問題を確認して提出',
                  body: (
                    <>
                      この Web サイトで問題文を確認し、Discord の <InlineCode>/submit</InlineCode> にソースコードを添付して提出します。ジャッジ結果は Bot から DM で届きます。
                    </>
                  ),
                },
              ].map((item) => (
                <Box key={item.step} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
                  <Box
                    sx={{
                      width: 22,
                      height: 22,
                      mt: 0.15,
                      borderRadius: '50%',
                      border: '1px solid #d0d7de',
                      bgcolor: '#f6f8fa',
                      color: '#24292f',
                      fontFamily: 'monospace',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    {item.step}
                  </Box>
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 0.35 }}>
                      {item.title}
                    </Typography>
                    <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.7 }}>
                      {item.body}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          )}

          {openGuide === 'rating' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 0.5 }}>
                  算出方法
                </Typography>
                <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.75 }}>
                  コンテスト終了後、参加人数・参加者のレート帯・各問題の AC 率と配点からパフォーマンスを計算し、レーティングを更新します。参加人数が少ない回でも極端な増減が起きないよう重み付けを行っています。
                </Typography>
              </Box>

              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 1 }}>
                  レート帯と色
                </Typography>
                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    border: '1px solid #d0d7de',
                    borderRadius: 1,
                    overflow: 'hidden',
                  }}
                >
                  {RATING_TIERS.map((tier, idx) => (
                    <Box
                      key={tier.name}
                      sx={{
                        px: 1.5,
                        py: 0.9,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        borderBottom: idx < RATING_TIERS.length - 2 ? '1px solid #eaeef2' : 'none',
                        borderRight: idx % 2 === 0 ? '1px solid #eaeef2' : 'none',
                        bgcolor: '#ffffff',
                      }}
                    >
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                        <Box
                          sx={{
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                            bgcolor: tier.color,
                            flexShrink: 0,
                          }}
                        />
                        <Typography variant="body2" sx={{ fontWeight: 600, color: tier.color }}>
                          {tier.name}
                        </Typography>
                      </Box>
                      <Typography variant="caption" sx={{ fontFamily: 'monospace', color: '#57606a' }}>
                        {tier.range}
                      </Typography>
                    </Box>
                  ))}
                </Box>
              </Box>
            </Box>
          )}

          {openGuide === 'rules' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 0.75 }}>
                  得点・順位の決まり方
                </Typography>
                <Box
                  component="ul"
                  sx={{
                    m: 0,
                    pl: 2.25,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.6,
                    color: '#57606a',
                    fontSize: '0.875rem',
                    lineHeight: 1.7,
                  }}
                >
                  <li>各問題で初めて AC したときに配点が加算されます（2回目以降の AC による加点はありません）。</li>
                  <li>同点の場合は、最後に初 AC を獲得した時刻が早い参加者が上位になります。</li>
                  <li>コンテスト開催期間外の提出は原則受け付けられません。</li>
                </Box>
              </Box>

              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 1 }}>
                  ジャッジ判定
                </Typography>
                <TableContainer sx={{ border: '1px solid #d0d7de', borderRadius: 1 }}>
                  <Table size="small">
                    <TableBody>
                      {JUDGE_STATUSES.map((st) => (
                        <TableRow key={st.code} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                          <TableCell sx={{ width: 68, py: 0.85, pl: 1.5, pr: 1 }}>
                            <Box
                              component="span"
                              sx={{
                                display: 'inline-block',
                                minWidth: 40,
                                textAlign: 'center',
                                px: 0.75,
                                py: 0.15,
                                borderRadius: 0.75,
                                bgcolor: st.bg,
                                color: st.color,
                                fontFamily: 'monospace',
                                fontSize: '0.76rem',
                                fontWeight: 700,
                              }}
                            >
                              {st.code}
                            </Box>
                          </TableCell>
                          <TableCell sx={{ py: 0.85, color: '#57606a', fontSize: '0.84rem' }}>
                            {st.desc}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Box>
            </Box>
          )}
        </DialogContent>

        <DialogActions sx={{ px: 2.5, py: 1.25, bgcolor: '#f6f8fa' }}>
          <Button
            onClick={() => setOpenGuide(null)}
            size="small"
            variant="outlined"
            sx={{
              color: '#24292f',
              borderColor: '#d0d7de',
              bgcolor: '#ffffff',
              '&:hover': { bgcolor: '#f3f4f6', borderColor: '#afb8c1' },
            }}
          >
            閉じる
          </Button>
        </DialogActions>
      </Dialog>
    </Container>
  );
}