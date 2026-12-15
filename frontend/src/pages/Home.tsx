import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Avatar,
  Box,
  Container,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import AnnouncementDialog, { getAnnouncementTagStyle } from '../components/AnnouncementDialog';
import GuideDialog, { type GuideKey } from '../components/GuideDialog';
import LoadingSpinner from '../components/LoadingSpinner';
import Panel from '../components/Panel';
import type {
  AnnouncementItem,
  AnnouncementsPayload,
  ContestSummary,
  LanguageEntry,
  RawLanguageConfig,
  UserSummary,
  UsersIndexData,
} from '../types/discoder';
import { fetchPublicJsonOrDefault } from '../utils/fetch';
import {
  formatDateOnlyOrDash,
  formatDateTimeYmdHm,
  formatDurationHm,
  getContestPhase,
} from '../utils/format';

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

const DISCORD_COMMANDS = [
  { cmd: '/register', note: 'ユーザー登録' },
  { cmd: '/join_contest contest:<ID>', note: '参加登録' },
  { cmd: '/submit contest:<ID> problem:<ID>', note: '提出' },
];

const DOCUMENT_LINKS: { key: Exclude<GuideKey, null>; label: string }[] = [
  { key: 'howto', label: '参加・提出の手順' },
  { key: 'commands', label: 'コマンドチートシート' },
  { key: 'hosting', label: 'コンテスト開催の手引き' },
  { key: 'rating', label: 'レーティング仕様' },
  { key: 'rules', label: 'ジャッジ・提出ルール' },
];

export default function Home() {
  const [contests, setContests] = useState<ContestSummary[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);
  const [openGuide, setOpenGuide] = useState<GuideKey>(null);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);
  const [showAllAnnouncements, setShowAllAnnouncements] = useState(false);
  const [languages, setLanguages] = useState<LanguageEntry[]>([]);

  useEffect(() => {
    const fetchContests = fetchPublicJsonOrDefault<ContestSummary[]>('contests/index.json', [], {
      cacheBust: true,
    }).then((list) => (Array.isArray(list) ? list : []));

    const fetchUsers = fetchPublicJsonOrDefault<UsersIndexData>(
      'users/index.json',
      { updated_at: '', users: [] },
      { cacheBust: true }
    ).then((data) => (Array.isArray(data) ? [] : data.users || []));

    const fetchAnnouncements = fetchPublicJsonOrDefault<AnnouncementsPayload>(
      'announcements.json',
      { updated_at: '', channel_id: '', announcements: [] },
      { cacheBust: true }
    ).then((data) => (Array.isArray(data) ? [] : data.announcements || []));

    const fetchLanguages = fetchPublicJsonOrDefault<Record<string, RawLanguageConfig>>(
      'languages.json',
      {},
      { cacheBust: true }
    ).then((data) => (data && !Array.isArray(data) ? parseLanguagesJson(data) : []));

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
      if (getContestPhase(c.start_time, c.end_time) === 'ended') {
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
              <LoadingSpinner size={22} py={3} />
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
                      const phase = getContestPhase(c.start_time, c.end_time);
                      return (
                        <TableRow key={c.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'nowrap', color: '#57606a' }}>
                            {formatDateTimeYmdHm(c.start_time)}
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
                            {formatDurationHm(c.start_time, c.end_time)}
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
              <LoadingSpinner size={22} py={3} />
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
                          {formatDateTimeYmdHm(c.start_time)}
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
              <LoadingSpinner size={22} py={3} />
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
                        {formatDateOnlyOrDash(item.published_at)}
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
              <LoadingSpinner size={22} py={3} />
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
              <LoadingSpinner size={20} py={2.5} />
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
              {DOCUMENT_LINKS.map((link, idx, arr) => (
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

      <AnnouncementDialog
        announcement={selectedAnnouncement}
        onClose={() => setSelectedAnnouncement(null)}
      />

      <GuideDialog
        openGuide={openGuide}
        onClose={() => setOpenGuide(null)}
        languages={languages}
        copiedCmd={copiedCmd}
        onCopy={handleCopy}
      />
    </Container>
  );
}