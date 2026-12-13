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
  Tabs,
  Tab,
} from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';
import type { UserSummary } from './UserRanking';
import CloseIcon from '@mui/icons-material/Close';
import MarkdownRenderer from '../components/MarkdownRenderer';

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

type GuideKey = 'howto' | 'commands' | 'hosting' | 'languages' | 'rating' | 'rules' | null;

interface RawLanguageConfig {
  package?: string;
  check_cmd?: string;
  version_cmd?: string;
  compile_cmd?: string;
  run_cmd?: string;
}

interface LanguageEntry {
  ext: string;
  name: string;
  runtime: string;
  compileCmd: string;
  runCmd: string;
}

const LANGUAGE_NAME_MAP: Record<string, string> = {
  '.cpp': 'C++',
  '.py': 'Python 3',
  '.pypy': 'PyPy 3',
  '.rs': 'Rust',
  '.java': 'Java',
  '.go': 'Go',
  '.c': 'C',
  '.cs': 'C#',
  '.js': 'JavaScript',
  '.rb': 'Ruby',
};

function parseLanguagesJson(raw: Record<string, RawLanguageConfig>): LanguageEntry[] {
  return Object.entries(raw).map(([ext, cfg]) => ({
    ext,
    name: LANGUAGE_NAME_MAP[ext] || cfg.package || ext,
    runtime: cfg.check_cmd || cfg.package || '-',
    compileCmd: (cfg.compile_cmd || '').replace('/host/{filepath}', '<source>'),
    runCmd: (cfg.run_cmd || '').replace('/host/{filepath}', '<source>'),
  }));
}

interface AnnouncementItem {
  id: string;
  tag: string;
  title: string;
  body: string;
  author_name?: string;
  author_avatar?: string;
  published_at: string;
  edited_at?: string | null;
  discord_url?: string;
  images?: string[];
}

interface AnnouncementsPayload {
  updated_at: string;
  channel_id: string;
  announcements: AnnouncementItem[];
}

function getAnnouncementTagStyle(tag: string) {
  switch (tag) {
    case '更新':
    case 'アップデート':
      return { color: '#1a7f37', borderColor: '#82cc99', bgcolor: '#f0fdf4' };
    case '告知':
    case 'お知らせ':
    case 'ニュース':
      return { color: '#0969da', borderColor: '#80ccff', bgcolor: '#f0f7ff' };
    case '重要':
    case '緊急':
    case '障害':
      return { color: '#cf222e', borderColor: '#ff8182', bgcolor: '#fff5f5' };
    case 'メンテ':
    case 'メンテナンス':
      return { color: '#9a6700', borderColor: '#d4a72c', bgcolor: '#fffbeb' };
    case '雑用':
    default:
      return { color: '#57606a', borderColor: '#d0d7de', bgcolor: '#ffffff' };
  }
}

function formatDateOnly(iso: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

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
  { name: 'Gray', range: '0 - 399', stability: '1.00', color: '#808080' },
  { name: 'Brown', range: '400 - 799', stability: '1.00', color: '#804000' },
  { name: 'Green', range: '800 - 1199', stability: '0.96', color: '#008000' },
  { name: 'Cyan', range: '1200 - 1599', stability: '0.92', color: '#00C0C0' },
  { name: 'Blue', range: '1600 - 1999', stability: '0.88', color: '#0000FF' },
  { name: 'Yellow', range: '2000 - 2399', stability: '0.85', color: '#C0C000' },
  { name: 'Orange', range: '2400 - 2799', stability: '0.82', color: '#FF8000' },
  { name: 'Red', range: '2800+', stability: '0.80', color: '#FF0000' },
];

function FormulaBox({ tex }: { tex: string }) {
  return (
    <Box
      sx={{
        mt: 0.75,
        px: 1.5,
        py: 0.75,
        borderRadius: 1,
        bgcolor: '#f6f8fa',
        border: '1px solid #d0d7de',
        overflowX: 'auto',
        '& p': { m: 0 },
        '& .katex-display': { my: 0.25 },
        '& .katex': { fontSize: '0.92rem' },
      }}
    >
      <MarkdownRenderer content={`$$\n${tex}\n$$`} />
    </Box>
  );
}

const JUDGE_STATUSES = [
  { code: 'AC', color: '#1a7f37', bg: '#dafbe1', desc: '正解（すべてのテストケースを通過）' },
  { code: 'WA', color: '#9a6700', bg: '#fff8c5', desc: '不正解（出力が期待値と一致しない）' },
  { code: 'TLE', color: '#9a6700', bg: '#fff8c5', desc: '実行時間制限超過' },
  { code: 'RE', color: '#cf222e', bg: '#ffebe9', desc: '実行時エラーまたはメモリ制限超過' },
  { code: 'CE', color: '#57606a', bg: '#eaeef2', desc: 'コンパイルエラー' },
];

interface CommandSheetItem {
  syntax: string;
  copyText: string;
  role?: 'Staff+' | 'Admin';
  desc: string;
}

const USER_COMMAND_SHEET: CommandSheetItem[] = [
  {
    syntax: '/register',
    copyText: '/register',
    desc: 'Discoder にユーザー登録します（初回のみ必要）',
  },
  {
    syntax: '/profile',
    copyText: '/profile',
    desc: '自分の登録情報と現在のロールを確認します',
  },
  {
    syntax: '/join_contest contest:<ID>',
    copyText: '/join_contest contest:',
    desc: '指定したコンテストにエントリーします',
  },
  {
    syntax: '/submit contest:<ID> problem:<ID> file:<添付>',
    copyText: '/submit contest: problem:',
    desc: 'ソースコードを提出します（開始前は不可・終了後は未エントリーでも Upsolve 提出可）',
  },
  {
    syntax: '/contest_ranking contest:<ID> [mode]',
    copyText: '/contest_ranking contest:',
    desc: '順位表を表示します。mode 省略時は本番順位表、overall で終了後込みを表示',
  },
];

const ADMIN_COMMAND_SHEET: CommandSheetItem[] = [
  {
    syntax: '/create_heuristic_problem name title statement testcases scorer score_mode [config]',
    copyText: '/create_heuristic_problem',
    role: 'Staff+',
    desc: 'Scorer 付きのヒューリスティック問題を新規登録します',
  },
  {
    syntax: '/create_problem name title statement testcases [config]',
    copyText: '/create_problem',
    role: 'Staff+',
    desc: '問題文 (.md) とテストケース (.zip) から問題を新規登録します',
  },
  {
    syntax: '/list_problems',
    copyText: '/list_problems',
    role: 'Staff+',
    desc: '登録済みの問題一覧を表示します',
  },
  {
    syntax: '/add_problem problem:<ID> contest:<ID>',
    copyText: '/add_problem problem: contest:',
    role: 'Staff+',
    desc: '既存の問題を指定したコンテストに追加します',
  },
  {
    syntax: '/import_md file:<.md>',
    copyText: '/import_md',
    role: 'Staff+',
    desc: 'メタデータ付き Markdown からコンテストや問題を自動構築します',
  },
  {
    syntax: '/publish_contest contest:<ID>',
    copyText: '/publish_contest contest:',
    role: 'Staff+',
    desc: '指定コンテストの問題・順位表を Web サイトへ公開・更新します',
  },
  {
    syntax: '/recalc_ratings',
    copyText: '/recalc_ratings',
    role: 'Staff+',
    desc: '全終了コンテストのレートを頭から再計算し、ユーザー情報を Web 同期します',
  },
  {
    syntax: '/test_problem problem:<ID> file:<添付>',
    copyText: '/test_problem problem:',
    role: 'Admin',
    desc: '問題のテストケースに対して想定解などを検証実行します（順位・レートに無影響）',
  },
  {
    syntax: '/set_role target:<User> role:<admin|staff|user>',
    copyText: '/set_role',
    role: 'Admin',
    desc: 'ユーザーの権限ロールを変更します',
  },
  {
    syntax: '/sandbox action:<status|start|stop|delete>',
    copyText: '/sandbox action:status',
    role: 'Admin',
    desc: 'ジャッジ用 Docker サンドボックスコンテナの状態確認・起動・停止・削除を行います',
  },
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
  const [cmdTab, setCmdTab] = useState<'user' | 'admin'>('user');
  const [hostingTab, setHostingTab] = useState<'algorithm' | 'heuristic'>('algorithm');
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);
  const [showAllAnnouncements, setShowAllAnnouncements] = useState(false);
  const [languages, setLanguages] = useState<LanguageEntry[]>([]);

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
        if (!res.ok || ct.includes('text/html')) {
          return { updated_at: '', users: [] } as UsersIndexData;
        }
        return res.json() as Promise<UsersIndexData>;
      })
      .then((data) => (Array.isArray(data) ? [] : data.users || []))
      .catch(() => []);

    const fetchAnnouncements = fetch(`${baseUrl}announcements.json${cacheBust}`)
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || ct.includes('text/html')) {
          return { updated_at: '', channel_id: '', announcements: [] } as AnnouncementsPayload;
        }
        return res.json() as Promise<AnnouncementsPayload>;
      })
      .then((data) => (Array.isArray(data) ? [] : data.announcements || []))
      .catch(() => []);

    const fetchLanguages = fetch(`${baseUrl}languages.json${cacheBust}`)
      .then((res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || ct.includes('text/html')) return {};
        return res.json() as Promise<Record<string, RawLanguageConfig>>;
      })
      .then((data) => (data && !Array.isArray(data) ? parseLanguagesJson(data) : []))
      .catch(() => []);

    Promise.all([fetchContests, fetchUsers, fetchAnnouncements, fetchLanguages])
      .then(([contestList, userList, announcementList, languageList]) => {
        setContests(contestList);
        setUsers(userList);
        setAnnouncements(announcementList);
        setLanguages(languageList);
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
          <Panel
            title="お知らせ"
            action={
              announcements.length > 6 ? (
                <Typography
                  component="button"
                  type="button"
                  onClick={() => setShowAllAnnouncements((prev) => !prev)}
                  variant="caption"
                  sx={{
                    border: 0,
                    p: 0,
                    bgcolor: 'transparent',
                    cursor: 'pointer',
                    color: '#0969da',
                    '&:hover': { textDecoration: 'underline' },
                  }}
                >
                  {showAllAnnouncements ? '折りたたむ' : `すべて見る (${announcements.length}件)`}
                </Typography>
              ) : undefined
            }
          >
            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                <CircularProgress size={22} />
              </Box>
            ) : announcements.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2, color: '#57606a' }}>
                現在お知らせはありません。
              </Typography>
            ) : (
              <Box>
                {(showAllAnnouncements ? announcements : announcements.slice(0, 6)).map((item, idx, arr) => {
                  const tagStyle = getAnnouncementTagStyle(item.tag);
                  return (
                    <Box
                      key={item.id}
                      onClick={() => setSelectedAnnouncement(item)}
                      sx={{
                        px: 2,
                        py: 1.25,
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 1.5,
                        cursor: 'pointer',
                        borderBottom: idx < arr.length - 1 ? '1px solid #eaeef2' : 'none',
                        '&:hover': { bgcolor: '#f6f8fa' },
                        '&:hover .announcement-title': { color: '#0969da', textDecoration: 'underline' },
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{ fontFamily: 'monospace', color: '#57606a', flexShrink: 0 }}
                      >
                        {formatDateOnly(item.published_at)}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          px: 0.75,
                          py: 0.1,
                          borderRadius: 0.75,
                          border: '1px solid',
                          borderColor: tagStyle.borderColor,
                          bgcolor: tagStyle.bgcolor,
                          color: tagStyle.color,
                          fontSize: '0.7rem',
                          fontWeight: 600,
                          flexShrink: 0,
                          minWidth: 42,
                          textAlign: 'center',
                        }}
                      >
                        {item.tag}
                      </Typography>
                      <Typography
                        className="announcement-title"
                        variant="body2"
                        sx={{ color: '#24292f', lineHeight: 1.5 }}
                      >
                        {item.title}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            )}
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

          {/* 対応言語 */}
          <Panel
            title={`対応言語 (${languages.length})`}
            action={
              languages.length > 0 ? (
                <Typography
                  component="button"
                  type="button"
                  onClick={() => setOpenGuide('languages')}
                  variant="caption"
                  sx={{
                    border: 0,
                    p: 0,
                    bgcolor: 'transparent',
                    cursor: 'pointer',
                    color: '#0969da',
                    '&:hover': { textDecoration: 'underline' },
                  }}
                >
                  詳細
                </Typography>
              ) : undefined
            }
          >
            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 2.5 }}>
                <CircularProgress size={20} />
              </Box>
            ) : languages.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2, color: '#57606a' }}>
                対応言語情報がありません。
              </Typography>
            ) : (
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                }}
              >
                {languages.map((lang, idx) => {
                  const isLastRow = idx >= languages.length - (languages.length % 2 === 0 ? 2 : 1);
                  return (
                    <Box
                      key={lang.ext}
                      onClick={() => setOpenGuide('languages')}
                      sx={{
                        px: 1.5,
                        py: 0.9,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 0.75,
                        cursor: 'pointer',
                        borderBottom: isLastRow ? 'none' : '1px solid #eaeef2',
                        borderRight: idx % 2 === 0 ? '1px solid #eaeef2' : 'none',
                        '&:hover': { bgcolor: '#f6f8fa' },
                      }}
                    >
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600, color: '#24292f', fontSize: '0.82rem' }}>
                        {lang.name}
                      </Typography>
                      <Box
                        component="code"
                        sx={{
                          px: 0.6,
                          py: 0.05,
                          borderRadius: 0.75,
                          bgcolor: '#f6f8fa',
                          border: '1px solid #d0d7de',
                          fontFamily: 'monospace',
                          fontSize: '0.72rem',
                          color: '#57606a',
                          flexShrink: 0,
                        }}
                      >
                        {lang.ext}
                      </Box>
                    </Box>
                  );
                })}
              </Box>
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
                { key: 'commands' as const, label: 'コマンドチートシート' },
                { key: 'hosting' as const, label: 'コンテスト開催の手引き' },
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

      {/* お知らせ詳細モーダル */}
      <Dialog
        open={selectedAnnouncement !== null}
        onClose={() => setSelectedAnnouncement(null)}
        maxWidth="md"
        fullWidth
        slotProps={{
          paper: {
            elevation: 0,
            sx: {
              borderRadius: 1.5,
              border: '1px solid #d0d7de',
              overflow: 'hidden',
            },
          },
        }}
      >
        {selectedAnnouncement && (() => {
          const tagStyle = getAnnouncementTagStyle(selectedAnnouncement.tag);
          return (
            <>
              <DialogTitle
                sx={{
                  px: 2.5,
                  py: 1.5,
                  bgcolor: '#f6f8fa',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 1.5,
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                  <Box
                    component="span"
                    sx={{
                      px: 0.85,
                      py: 0.15,
                      borderRadius: 0.75,
                      border: '1px solid',
                      borderColor: tagStyle.borderColor,
                      bgcolor: tagStyle.bgcolor,
                      color: tagStyle.color,
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {selectedAnnouncement.tag}
                  </Box>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#24292f' }}>
                    {selectedAnnouncement.title}
                  </Typography>
                </Box>
                <IconButton size="small" onClick={() => setSelectedAnnouncement(null)} aria-label="閉じる">
                  <CloseIcon sx={{ fontSize: 18, color: '#57606a' }} />
                </IconButton>
              </DialogTitle>

              <DialogContent dividers sx={{ px: 2.5, py: 2.25, borderColor: '#d0d7de' }}>
                {/* 投稿日時・投稿者メタ情報 */}
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: 1,
                    pb: 1.5,
                    mb: 2,
                    borderBottom: '1px solid #eaeef2',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                    {selectedAnnouncement.author_name && (
                      <>
                        <Avatar
                          src={selectedAnnouncement.author_avatar || undefined}
                          alt={selectedAnnouncement.author_name}
                          sx={{ width: 22, height: 22, fontSize: '0.7rem' }}
                        >
                          {selectedAnnouncement.author_name.slice(0, 1).toUpperCase()}
                        </Avatar>
                        <Typography variant="caption" sx={{ fontWeight: 600, color: '#24292f' }}>
                          {selectedAnnouncement.author_name}
                        </Typography>
                      </>
                    )}
                  </Box>
                  <Typography variant="caption" sx={{ fontFamily: 'monospace', color: '#57606a' }}>
                    投稿: {formatStartTime(selectedAnnouncement.published_at)}
                    {selectedAnnouncement.edited_at &&
                      ` (編集: ${formatStartTime(selectedAnnouncement.edited_at)})`}
                  </Typography>
                </Box>

                {/* 本文（Markdownレンダリング） */}
                {selectedAnnouncement.body ? (
                  <Box sx={{ fontSize: '0.9rem', color: '#24292f', '& p:first-of-type': { mt: 0 }, '& p:last-of-type': { mb: 0 } }}>
                    <MarkdownRenderer content={selectedAnnouncement.body} />
                  </Box>
                ) : (
                  <Typography variant="body2" sx={{ color: '#57606a' }}>
                    本文はありません。
                  </Typography>
                )}

                {/* 添付画像がある場合 */}
                {selectedAnnouncement.images && selectedAnnouncement.images.length > 0 && (
                  <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                    {selectedAnnouncement.images.map((url, idx) => (
                      <Box
                        key={`${selectedAnnouncement.id}-img-${idx}`}
                        component="img"
                        src={url}
                        alt={`添付画像 ${idx + 1}`}
                        sx={{
                          maxWidth: '100%',
                          maxHeight: 420,
                          objectFit: 'contain',
                          borderRadius: 1,
                          border: '1px solid #d0d7de',
                          bgcolor: '#f6f8fa',
                        }}
                      />
                    ))}
                  </Box>
                )}
              </DialogContent>

              <DialogActions
                sx={{
                  px: 2.5,
                  py: 1.25,
                  bgcolor: '#f6f8fa',
                  justifyContent: selectedAnnouncement.discord_url ? 'space-between' : 'flex-end',
                }}
              >
                {selectedAnnouncement.discord_url && (
                  <Button
                    component="a"
                    href={selectedAnnouncement.discord_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    size="small"
                    sx={{ color: '#0969da', textTransform: 'none' }}
                  >
                    Discord で開く ↗
                  </Button>
                )}
                <Button
                  onClick={() => setSelectedAnnouncement(null)}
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
            </>
          );
        })()}
      </Dialog>

      {/* ドキュメントモーダル */}
      <Dialog
        open={openGuide !== null}
        onClose={() => setOpenGuide(null)}
        maxWidth={openGuide === 'rating' || openGuide === 'languages' || openGuide === 'commands' || openGuide === 'hosting' ? 'md' : 'sm'}
        fullWidth
        slotProps={{
          paper: {
            elevation: 0,
            sx: {
              borderRadius: 1.5,
              border: '1px solid #d0d7de',
              overflow: 'hidden',
            },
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
            {openGuide === 'commands' && 'コマンドチートシート'}
            {openGuide === 'hosting' && 'コンテスト開催の手引き'}
            {openGuide === 'rating' && 'レーティング仕様'}
            {openGuide === 'rules' && 'ジャッジ・提出ルール'}
            {openGuide === 'languages' && '対応言語・実行環境'}
          </Typography>
          <IconButton size="small" onClick={() => setOpenGuide(null)} aria-label="閉じる">
            <CloseIcon sx={{ fontSize: 18, color: '#57606a' }} />
          </IconButton>
        </DialogTitle>

        <DialogContent dividers sx={{ px: 2.5, py: 2.5, borderColor: '#d0d7de' }}>
          {openGuide === 'hosting' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
              <Box sx={{ borderBottom: '1px solid #d0d7de' }}>
                <Tabs
                  value={hostingTab}
                  onChange={(_, v: 'algorithm' | 'heuristic') => setHostingTab(v)}
                  sx={{ minHeight: 38, '& .MuiTab-root': { minHeight: 38, py: 0.75, fontSize: '0.84rem', fontWeight: 600 } }}
                >
                  <Tab value="algorithm" label="アルゴリズム (通常形式)" />
                  <Tab value="heuristic" label="ヒューリスティック (AHC形式)" />
                </Tabs>
              </Box>

              {hostingTab === 'algorithm' ? (
                <>
                  <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.75 }}>
                    Admin / Staff が通常コンテストを企画してから終了・レート確定させるまでの標準手順です。操作はすべて Discord のスラッシュコマンドで行います。
                  </Typography>

                  {/* 手順 1〜5（アルゴリズム） */}
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {[
                      {
                        step: '1',
                        title: '事前準備（権限・ジャッジ環境の確認）',
                        body: (
                          <>
                            運営メンバーへ必要に応じて <InlineCode>/set_role</InlineCode>（Admin 専用）で <InlineCode>staff</InlineCode> 権限を付与します。続けて <InlineCode>/sandbox action:status</InlineCode> でジャッジ用コンテナが稼働中か確認し、停止していれば <InlineCode>/sandbox action:start</InlineCode> で起動しておきます。
                          </>
                        ),
                      },
                      {
                        step: '2',
                        title: '問題の作成とテストケース検証',
                        body: (
                          <>
                            <InlineCode>/create_problem</InlineCode> に問題ID・タイトル・問題文（<InlineCode>.md</InlineCode>）・テストケース（<InlineCode>.zip</InlineCode>）・任意で設定ファイル（<InlineCode>config.json</InlineCode>）を添付して登録します。登録後、開始前に Admin が <InlineCode>/test_problem</InlineCode> で想定解を実行し、AC 判定や実行時間・メモリ制限に問題がないか必ず検証してください（検証提出は順位・レートに影響しません）。
                          </>
                        ),
                      },
                      {
                        step: '3',
                        title: 'コンテストの構築と問題の紐づけ',
                        body: (
                          <>
                            コンテストのメタデータ（ID・タイトル・開始／終了時刻など）を記載した Markdown を <InlineCode>/import_md</InlineCode> で取り込み、コンテストを作成します。既存の問題を割り当てる場合は <InlineCode>/list_problems</InlineCode> で問題IDを確認のうえ <InlineCode>/add_problem</InlineCode> で追加します。
                          </>
                        ),
                      },
                      {
                        step: '4',
                        title: 'Web 公開と参加者へのアナウンス',
                        body: (
                          <>
                            <InlineCode>/publish_contest contest:&lt;ID&gt;</InlineCode> を実行すると、問題データと初期順位表が <InlineCode>frontend/public/contests/</InlineCode> へ出力されます。フロントエンドへ反映・公開したうえで、参加者に <InlineCode>/register</InlineCode> と <InlineCode>/join_contest contest:&lt;ID&gt;</InlineCode> の実行を案内してください（開始前の <InlineCode>/submit</InlineCode> は自動でブロックされます）。
                          </>
                        ),
                      },
                      {
                        step: '5',
                        title: '開催中の運用と終了後のレート確定',
                        body: (
                          <>
                            開催中はスケジューラが自動で順位表 JSON を定期更新します。終了時刻を過ぎると、スケジューラが未計算のコンテストを検知して<strong>時間内（本番）の成績のみ</strong>でレーティングを1回だけ確定し、ユーザー情報を Web 出力します。終了後の <InlineCode>/submit</InlineCode> は自動で Upsolve 提出扱いとなり、本番順位・ユーザーレーティングには影響しません。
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

                  {/* 添付ファイルの形式リファレンス */}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                      gap: 1.5,
                    }}
                  >
                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 1,
                        bgcolor: '#f6f8fa',
                        border: '1px solid #d0d7de',
                      }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 700, color: '#24292f', display: 'block', mb: 0.75 }}>
                        testcases.zip のフォルダ構成
                      </Typography>
                      <Box
                        component="pre"
                        sx={{
                          m: 0,
                          fontFamily: 'monospace',
                          fontSize: '0.76rem',
                          lineHeight: 1.6,
                          color: '#24292f',
                          overflowX: 'auto',
                        }}
                      >
{`testcases.zip
├── in/
│   ├── sample1.in
│   └── case1.in
└── out/
    ├── sample1.out
    └── case1.out`}
                      </Box>
                    </Box>

                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 1,
                        bgcolor: '#f6f8fa',
                        border: '1px solid #d0d7de',
                      }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 700, color: '#24292f', display: 'block', mb: 0.75 }}>
                        config.json の記述例（省略可）
                      </Typography>
                      <Box
                        component="pre"
                        sx={{
                          m: 0,
                          fontFamily: 'monospace',
                          fontSize: '0.76rem',
                          lineHeight: 1.6,
                          color: '#24292f',
                          overflowX: 'auto',
                        }}
                      >
{`{
  "score": 200,
  "time_limit": 2.0,
  "memory_limit": 256
}`}
                      </Box>
                    </Box>
                  </Box>

                  {/* 運用上の補足・配点目安 */}
                  <Box
                    sx={{
                      px: 1.75,
                      py: 1.25,
                      borderRadius: 1,
                      border: '1px solid #d0d7de',
                      bgcolor: '#ffffff',
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: '#24292f', display: 'block', mb: 0.5 }}>
                      運用上の注意・配点目安
                    </Typography>
                    <Box
                      component="ul"
                      sx={{
                        m: 0,
                        pl: 2.25,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.4,
                        color: '#57606a',
                        fontSize: '0.8rem',
                        lineHeight: 1.65,
                      }}
                    >
                      <li>
                        少人数回は配点から推定する事前難易度の影響が大きくなるため、配点は原則 <InlineCode>100(灰)</InlineCode> / <InlineCode>200(茶)</InlineCode> / <InlineCode>300(緑)</InlineCode> / <InlineCode>400(水)</InlineCode> / <InlineCode>500(青)</InlineCode> を目安に統一してください。
                      </li>
                      <li>
                        問題文や配点を修正した際は <InlineCode>/publish_contest</InlineCode> を再実行すると Web 側へ即時反映されます。
                      </li>
                      <li>
                        レート計算式の変更などで過去の全終了コンテストをやり直す場合のみ <InlineCode>/recalc_ratings</InlineCode> を実行してください（通常開催時は自動確定されるため不要です）。
                      </li>
                    </Box>
                  </Box>
                </>
              ) : (
                <>
                  <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.75 }}>
                    最適化問題（AHC 形式）のコンテストを開催する手順です。正解出力ファイル（<InlineCode>.out</InlineCode>）の代わりに、入力と解答出力を受け取って採点する <strong>Scorer プログラム</strong> を添付して問題を作成します。
                  </Typography>

                  {/* 手順 1〜5（ヒューリスティック） */}
                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                    {[
                      {
                        step: '1',
                        title: '事前準備（ジャッジ環境・Scorer 言語の確認）',
                        body: (
                          <>
                            <InlineCode>/sandbox action:status</InlineCode> でジャッジ用コンテナが稼働中か確認します。Scorer には <InlineCode>languages.json</InlineCode> に登録されている任意の言語（<InlineCode>.py</InlineCode> / <InlineCode>.cpp</InlineCode> / <InlineCode>.rs</InlineCode> / <InlineCode>.go</InlineCode> 等）を使用できます。
                          </>
                        ),
                      },
                      {
                        step: '2',
                        title: 'ヒューリスティック問題の作成と Scorer 検証',
                        body: (
                          <>
                            <InlineCode>/create_heuristic_problem</InlineCode> に問題ID・タイトル・問題文（<InlineCode>.md</InlineCode>）・入力のみの <InlineCode>testcases.zip</InlineCode>・採点プログラム（<InlineCode>scorer</InlineCode>）・集計方式（<InlineCode>score_mode</InlineCode>）・任意で <InlineCode>config.json</InlineCode> を添付して登録します。登録後、Admin が <InlineCode>/test_problem</InlineCode> でサンプル解を実行し、採点結果や制約違反時の <InlineCode>WA</InlineCode> 判定を検証してください。
                          </>
                        ),
                      },
                      {
                        step: '3',
                        title: 'ヒューリスティックコンテストの作成と問題追加',
                        body: (
                          <>
                            <InlineCode>/import_md</InlineCode> でコンテスト定義 Markdown をアップロードする際、オプションの <InlineCode>type</InlineCode> で <strong>ヒューリスティック (AHC形式)</strong> を選択します（フロントマターに <InlineCode>contest_type: heuristic</InlineCode> と記述しても自動認識されます）。続けて <InlineCode>/add_problem</InlineCode> で問題を紐づけます。
                          </>
                        ),
                      },
                      {
                        step: '4',
                        title: 'Web 公開と参加者へのアナウンス',
                        body: (
                          <>
                            <InlineCode>/publish_contest contest:&lt;ID&gt;</InlineCode> で問題と初期順位表を出力します。相対スコア方式（<InlineCode>relative_max</InlineCode> / <InlineCode>relative_min</InlineCode>）の場合、順位表には 1 ケースあたり <InlineCode>10^9</InlineCode> 点基準の換算得点と、元の評価値（生スコア）の両方が表示されます。
                          </>
                        ),
                      },
                      {
                        step: '5',
                        title: '開催中のスコア集計と終了後のレート確定',
                        body: (
                          <>
                            開催中は提出ごとに全ケースが採点され、相対スコアがリアルタイムに再計算されます。終了時刻を過ぎると、本番提出の順位に基づく相対パフォーマンスでレーティングが1回だけ確定し、終了後の提出は Upsolve 扱いとなります。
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

                  {/* 添付ファイルの形式リファレンス（HC用） */}
                  <Box
                    sx={{
                      display: 'grid',
                      gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
                      gap: 1.5,
                    }}
                  >
                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 1,
                        bgcolor: '#f6f8fa',
                        border: '1px solid #d0d7de',
                      }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 700, color: '#24292f', display: 'block', mb: 0.75 }}>
                        testcases.zip の構成（入力ファイルのみ）
                      </Typography>
                      <Box
                        component="pre"
                        sx={{
                          m: 0,
                          fontFamily: 'monospace',
                          fontSize: '0.76rem',
                          lineHeight: 1.6,
                          color: '#24292f',
                          overflowX: 'auto',
                        }}
                      >
{`testcases.zip
├── case1.in   (または .txt)
├── case2.in
└── case3.in
# out/ フォルダは不要です`}
                      </Box>
                    </Box>

                    <Box
                      sx={{
                        p: 1.5,
                        borderRadius: 1,
                        bgcolor: '#f6f8fa',
                        border: '1px solid #d0d7de',
                      }}
                    >
                      <Typography variant="caption" sx={{ fontWeight: 700, color: '#24292f', display: 'block', mb: 0.75 }}>
                        config.json の記述例（省略可）
                      </Typography>
                      <Box
                        component="pre"
                        sx={{
                          m: 0,
                          fontFamily: 'monospace',
                          fontSize: '0.76rem',
                          lineHeight: 1.6,
                          color: '#24292f',
                          overflowX: 'auto',
                        }}
                      >
{`{
  "time_limit": 2.0,
  "memory_limit": 512,
  "relative_scale": 1000000000,
  "partial_scoring": false
}`}
                      </Box>
                    </Box>
                  </Box>

                  {/* Scorer プログラムの入出力仕様 */}
                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: 1,
                      bgcolor: '#f6f8fa',
                      border: '1px solid #d0d7de',
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: '#24292f', display: 'block', mb: 0.6 }}>
                      Scorer プログラムの入出力仕様
                    </Typography>
                    <Typography variant="caption" sx={{ color: '#57606a', display: 'block', mb: 0.75, lineHeight: 1.6 }}>
                      ジャッジは <InlineCode>scorer &lt;入力ファイルパス&gt; &lt;解答出力ファイルパス&gt;</InlineCode> の引数で実行します。制約違反時は終了コード <InlineCode>1</InlineCode>（非0）で終了すると <InlineCode>WA</InlineCode> 扱いとなり、標準エラー出力の先頭が理由として表示されます。
                    </Typography>
                    <Box
                      component="pre"
                      sx={{
                        m: 0,
                        fontFamily: 'monospace',
                        fontSize: '0.75rem',
                        lineHeight: 1.6,
                        color: '#24292f',
                        overflowX: 'auto',
                      }}
                    >
{`# 正常時の標準出力（以下のいずれかの形式に対応）
123456
Score = 123456
{"score": 123456, "valid": true, "message": "turns=42"}`}
                    </Box>
                  </Box>

                  {/* 運用上の注意（HC用） */}
                  <Box
                    sx={{
                      px: 1.75,
                      py: 1.25,
                      borderRadius: 1,
                      border: '1px solid #d0d7de',
                      bgcolor: '#ffffff',
                    }}
                  >
                    <Typography variant="caption" sx={{ fontWeight: 700, color: '#24292f', display: 'block', mb: 0.5 }}>
                      運用上の注意（ヒューリスティック回）
                    </Typography>
                    <Box
                      component="ul"
                      sx={{
                        m: 0,
                        pl: 2.25,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 0.4,
                        color: '#57606a',
                        fontSize: '0.8rem',
                        lineHeight: 1.65,
                      }}
                    >
                      <li>
                        <InlineCode>relative_max</InlineCode> / <InlineCode>relative_min</InlineCode> では<strong>最新の有効提出</strong>が採用されます（<InlineCode>absolute_max</InlineCode> は最高得点の提出を採用）。
                      </li>
                      <li>
                        デフォルト（<InlineCode>partial_scoring: false</InlineCode>）では全テストケースを通過した提出のみ有効となります。一部ケースが失敗しても他ケースを合算したい場合は <InlineCode>true</InlineCode> に設定してください。
                      </li>
                      <li>
                        問題文や Scorer を修正した際は <InlineCode>/publish_contest</InlineCode> を再実行すると Web 側へ反映されます。
                      </li>
                    </Box>
                  </Box>
                </>
              )}
            </Box>
          )}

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

          {openGuide === 'commands' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <Box sx={{ borderBottom: '1px solid #d0d7de' }}>
                <Tabs
                  value={cmdTab}
                  onChange={(_, v: 'user' | 'admin') => setCmdTab(v)}
                  sx={{ minHeight: 38, '& .MuiTab-root': { minHeight: 38, py: 0.75, fontSize: '0.84rem', fontWeight: 600 } }}
                >
                  <Tab value="user" label={`参加者向け (${USER_COMMAND_SHEET.length})`} />
                  <Tab value="admin" label={`運営・管理者向け (${ADMIN_COMMAND_SHEET.length})`} />
                </Tabs>
              </Box>

              <TableContainer sx={{ border: '1px solid #d0d7de', borderRadius: 1 }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#f6f8fa' }}>
                    <TableRow sx={{ '& th': { color: '#57606a', fontWeight: 600, fontSize: '0.76rem', py: 0.85 } }}>
                      <TableCell sx={{ width: cmdTab === 'admin' ? '44%' : '46%' }}>コマンド</TableCell>
                      {cmdTab === 'admin' && <TableCell align="center" sx={{ width: 72 }}>権限</TableCell>}
                      <TableCell>用途</TableCell>
                      <TableCell align="center" sx={{ width: 44 }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {(cmdTab === 'user' ? USER_COMMAND_SHEET : ADMIN_COMMAND_SHEET).map((item) => {
                      const isCopied = copiedCmd === item.copyText;
                      return (
                        <TableRow key={item.syntax} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                          <TableCell sx={{ py: 1, verticalAlign: 'top' }}>
                            <Typography
                              component="code"
                              sx={{
                                display: 'inline-block',
                                fontFamily: 'monospace',
                                fontSize: '0.78rem',
                                color: '#24292f',
                                bgcolor: '#f6f8fa',
                                border: '1px solid #d0d7de',
                                borderRadius: 0.75,
                                px: 0.75,
                                py: 0.25,
                                wordBreak: 'break-word',
                              }}
                            >
                              {item.syntax}
                            </Typography>
                          </TableCell>
                          {cmdTab === 'admin' && (
                            <TableCell align="center" sx={{ py: 1, verticalAlign: 'top' }}>
                              <Box
                                component="span"
                                sx={{
                                  display: 'inline-block',
                                  px: 0.7,
                                  py: 0.1,
                                  borderRadius: 0.75,
                                  border: '1px solid',
                                  borderColor: item.role === 'Admin' ? '#cf222e' : '#9a6700',
                                  color: item.role === 'Admin' ? '#cf222e' : '#9a6700',
                                  fontSize: '0.68rem',
                                  fontWeight: 600,
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                {item.role}
                              </Box>
                            </TableCell>
                          )}
                          <TableCell sx={{ py: 1, verticalAlign: 'top', color: '#57606a', fontSize: '0.82rem', lineHeight: 1.6 }}>
                            {item.desc}
                          </TableCell>
                          <TableCell align="center" sx={{ py: 0.75, verticalAlign: 'top' }}>
                            <Tooltip title={isCopied ? 'コピー済み' : 'コマンドをコピー'} arrow>
                              <IconButton size="small" onClick={() => handleCopy(item.copyText)} sx={{ p: 0.5 }}>
                                {isCopied ? (
                                  <CheckIcon sx={{ fontSize: 15, color: '#1a7f37' }} />
                                ) : (
                                  <ContentCopyIcon sx={{ fontSize: 15, color: '#57606a' }} />
                                )}
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>

              <Typography variant="caption" sx={{ color: '#57606a' }}>
                ※ <code>[ ]</code> は省略可能なオプションです。グローバルコマンドの変更が Discord クライアントに反映されるまで最大数分かかる場合があります。
              </Typography>
            </Box>
          )}

          {openGuide === 'rating' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
              <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.75 }}>
                小〜中規模コンテストでもレーティングが極端に乱高下しないよう、<strong>参加人数・参加者のレート帯・問題のAC率と配点</strong>を組み合わせた IRT ベースのハイブリッドモデルで算出します（初期内部レート <InlineCode>600</InlineCode>）。
              </Typography>

              {/* Step 1 */}
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 0.35 }}>
                  1. 問題の推定難易度
                </Typography>
                <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.7 }}>
                  参加人数 <InlineCode>N</InlineCode>、各参加者の内部レート <InlineCode>R_j</InlineCode>、問題 <InlineCode>p</InlineCode> の AC 人数 <InlineCode>AC_p</InlineCode> から、ラプラス平滑化を用いて実測難易度 <InlineCode>D_p^emp</InlineCode> を求め、配点ベースの事前難易度 <InlineCode>D_p^prior</InlineCode> と人数重みで合成します。
                </Typography>
                <FormulaBox
                  tex={String.raw`\sum_{j=1}^{N} \frac{1}{1 + 10^{(D_p^{\mathrm{emp}} - R_j)/400}} = \frac{\mathrm{AC}_p + 0.5}{N + 1} N`}
                />
                <FormulaBox
                  tex={String.raw`D_p = w_{\mathrm{emp}} D_p^{\mathrm{emp}} + (1 - w_{\mathrm{emp}}) D_p^{\mathrm{prior}}, \quad w_{\mathrm{emp}} = \frac{N}{N + 5}`}
                />
              </Box>

              {/* Step 2 */}
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 0.35 }}>
                  2. パフォーマンス算出（相対順位 × 問題AC）
                </Typography>
                <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.7 }}>
                  同点平均順位 <InlineCode>r_i</InlineCode> から求める相対パフォーマンス <InlineCode>P_rel</InlineCode> と、獲得点 <InlineCode>S_i</InlineCode>・平均配点 <InlineCode>s̄</InlineCode>・平均難易度 <InlineCode>D̄</InlineCode> から求める問題パフォーマンス <InlineCode>P_prob</InlineCode> を、参加人数に応じた比率で合成します（少人数ほど問題基準、大人数ほど相対順位基準）。
                </Typography>
                <FormulaBox
                  tex={String.raw`0.5 + \sum_{j=1}^{N} \frac{1}{1 + 10^{(P_{\mathrm{rel}} - R_j)/400}} = r_i`}
                />
                <FormulaBox
                  tex={String.raw`\frac{0.5\bar{s}}{1 + 10^{(\bar{D} - P_{\mathrm{prob}})/400}} + \sum_{p} \frac{s_p}{1 + 10^{(D_p - P_{\mathrm{prob}})/400}} = S_i + 0.25\bar{s}`}
                />
                <FormulaBox
                  tex={String.raw`P = \mathrm{clamp}\!\left(w_{\mathrm{rel}} P_{\mathrm{rel}} + (1 - w_{\mathrm{rel}}) P_{\mathrm{prob}},\ -400,\ 3600\right), \quad w_{\mathrm{rel}} = \frac{N - 1}{N + 7}`}
                />
              </Box>

              {/* Step 3 */}
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 0.35 }}>
                  3. 内部レートの更新
                </Typography>
                <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.7 }}>
                  更新前の参加回数 <InlineCode>m</InlineCode>、参加人数重み <InlineCode>W_N</InlineCode>、現在の色レベルの安定係数 <InlineCode>c_stab</InlineCode> から学習率 <InlineCode>α</InlineCode> を決め、内部レートを更新します。
                </Typography>
                <FormulaBox
                  tex={String.raw`\alpha = \frac{1}{0.6\min(m, 5) + 2} \cdot \frac{N}{N + 4} \cdot c_{\mathrm{stab}}`}
                />
                <FormulaBox
                  tex={String.raw`R_{\mathrm{inner}}^{\mathrm{new}} = R_{\mathrm{inner}}^{\mathrm{old}} + \alpha \left(P - R_{\mathrm{inner}}^{\mathrm{old}}\right)`}
                />
              </Box>

              {/* Step 4 */}
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 0.35 }}>
                  4. 表示レーティングへの変換
                </Typography>
                <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.7 }}>
                  更新後の参加回数 <InlineCode>m&apos; = m + 1</InlineCode> に応じた立ち上がり補正を適用し、400未満は指数変換で正の値に丸めます。
                </Typography>
                <FormulaBox
                  tex={String.raw`R_{\mathrm{raw}} = R_{\mathrm{inner}}^{\mathrm{new}} - 350 \times 0.6^{m' - 1}`}
                />
                <FormulaBox
                  tex={String.raw`R_{\mathrm{display}} = \begin{cases} \mathrm{round}(R_{\mathrm{raw}}) & (R_{\mathrm{raw}} \ge 400) \\ \mathrm{round}\!\left(400 \cdot e^{(R_{\mathrm{raw}} - 400)/400}\right) & (R_{\mathrm{raw}} < 400) \end{cases}`}
                />
              </Box>

              {/* レート帯と安定係数テーブル */}
              <Box>
                <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 1 }}>
                  レート帯・色・安定係数
                </Typography>
                <TableContainer sx={{ border: '1px solid #d0d7de', borderRadius: 1 }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow sx={{ bgcolor: '#f6f8fa', '& th': { color: '#57606a', fontWeight: 600, fontSize: '0.76rem', py: 0.75 } }}>
                        <TableCell>ランク</TableCell>
                        <TableCell align="right">レーティング範囲</TableCell>
                        <TableCell align="right">安定係数 (c_stab)</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {RATING_TIERS.map((tier) => (
                        <TableRow key={tier.name} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                          <TableCell sx={{ py: 0.75 }}>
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
                          </TableCell>
                          <TableCell align="right" sx={{ py: 0.75, fontFamily: 'monospace', fontSize: '0.82rem', color: '#24292f' }}>
                            {tier.range}
                          </TableCell>
                          <TableCell align="right" sx={{ py: 0.75, fontFamily: 'monospace', fontSize: '0.82rem', color: '#57606a' }}>
                            {tier.stability}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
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

          {openGuide === 'languages' && (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
              <Typography variant="body2" sx={{ color: '#57606a', lineHeight: 1.7 }}>
                添付されたファイルの拡張子から言語を自動判別します。PyPy を使う場合は拡張子を <InlineCode>.pypy</InlineCode> にして提出してください。
              </Typography>

              <TableContainer sx={{ border: '1px solid #d0d7de', borderRadius: 1 }}>
                <Table size="small">
                  <TableHead sx={{ bgcolor: '#f6f8fa' }}>
                    <TableRow sx={{ '& th': { color: '#57606a', fontWeight: 600, fontSize: '0.76rem', py: 0.85 } }}>
                      <TableCell sx={{ width: 96 }}>言語</TableCell>
                      <TableCell sx={{ width: 76 }}>拡張子</TableCell>
                      <TableCell>コンパイル / 実行コマンド</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {languages.map((lang) => (
                      <TableRow key={lang.ext} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={{ py: 0.9, verticalAlign: 'top', fontWeight: 700, color: '#24292f', fontSize: '0.84rem' }}>
                          {lang.name}
                        </TableCell>
                        <TableCell sx={{ py: 0.9, verticalAlign: 'top' }}>
                          <InlineCode>{lang.ext}</InlineCode>
                        </TableCell>
                        <TableCell sx={{ py: 0.9, verticalAlign: 'top' }}>
                          {lang.compileCmd && (
                            <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace', color: '#24292f', mb: 0.25, wordBreak: 'break-all' }}>
                              Build: {lang.compileCmd}
                            </Typography>
                          )}
                          {lang.runCmd && (
                            <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace', color: '#57606a', wordBreak: 'break-all' }}>
                              Run: {lang.runCmd}
                            </Typography>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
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