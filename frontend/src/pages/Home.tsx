import { useMemo, useState } from 'react';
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
import { discoderApi, type HomeDataBundle } from '../api/discoderApi';
import LoadingSpinner from '../components/LoadingSpinner';
import Panel from '../components/Panel';
import { ROUTES } from '../constants/routes';
import { COLORS, INLINE_LINK_SX, SUBTLE_LINK_SX } from '../constants/tokens';
import AnnouncementDialog from '../features/announcements/AnnouncementDialog';
import { getAnnouncementTagStyle } from '../features/announcements/tagStyle';
import { splitHomeContests } from '../features/contests/logic';
import {
  DISCORD_QUICK_COMMANDS,
  DOCUMENT_LINKS,
  type GuideKey,
} from '../features/guides/data/guideData';
import GuideDialog from '../features/guides/GuideDialog';
import { getTopUsers } from '../features/users/logic';
import { useAsyncData } from '../hooks/useAsyncData';
import { useClipboard } from '../hooks/useClipboard';
import type { AnnouncementItem } from '../types/discoder';
import {
  formatDateOnlyOrDash,
  formatDateTimeYmdHm,
  formatDurationHm,
  getContestPhase,
} from '../utils/format';

const EMPTY_HOME_BUNDLE: HomeDataBundle = {
  contests: [],
  users: [],
  announcements: [],
  languages: [],
};

export default function Home() {
  const [openGuide, setOpenGuide] = useState<GuideKey>(null);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);
  const [showAllAnnouncements, setShowAllAnnouncements] = useState(false);

  const { copiedValue: copiedCmd, copy: handleCopy } = useClipboard();

  const { data, loading } = useAsyncData(
    (signal) => discoderApi.getHomeBundle(signal),
    [],
    { initialData: EMPTY_HOME_BUNDLE }
  );

  const { contests, users, announcements, languages } = data;

  const { activeOrUpcoming, recentEnded } = useMemo(
    () => splitHomeContests(contests),
    [contests]
  );

  const topUsers = useMemo(() => getTopUsers(users, 10), [users]);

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
              <Typography component={Link} to={ROUTES.contests} variant="caption" sx={INLINE_LINK_SX}>
                一覧を見る
              </Typography>
            }
          >
            {loading ? (
              <LoadingSpinner size={22} py={3} />
            ) : activeOrUpcoming.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
                現在予定されているコンテストはありません。
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.78rem' } }}>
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
                          <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'nowrap', color: COLORS.textSecondary }}>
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
                                  bgcolor: phase === 'active' ? COLORS.danger : COLORS.link,
                                }}
                              />
                              <Typography
                                component={Link}
                                to={ROUTES.contestDetail(c.id)}
                                variant="body2"
                                sx={{ ...INLINE_LINK_SX, fontWeight: 600 }}
                              >
                                {c.title}
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textSecondary }}>
                            {formatDurationHm(c.start_time, c.end_time)}
                          </TableCell>
                          <TableCell align="right">
                            <Typography
                              component={Link}
                              to={ROUTES.contestRanking(c.id)}
                              variant="caption"
                              sx={SUBTLE_LINK_SX}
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
              <Typography component={Link} to={ROUTES.contests} variant="caption" sx={INLINE_LINK_SX}>
                すべて見る
              </Typography>
            }
          >
            {loading ? (
              <LoadingSpinner size={22} py={3} />
            ) : recentEnded.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
                終了したコンテストはまだありません。
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.78rem' } }}>
                      <TableCell sx={{ width: 145 }}>開始日時</TableCell>
                      <TableCell>コンテスト名</TableCell>
                      <TableCell align="right" sx={{ width: 70 }}>問題数</TableCell>
                      <TableCell align="right" sx={{ width: 80 }}>順位表</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {recentEnded.map((c) => (
                      <TableRow key={c.id} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                        <TableCell sx={{ fontFamily: 'monospace', fontSize: '0.82rem', whiteSpace: 'nowrap', color: COLORS.textSecondary }}>
                          {formatDateTimeYmdHm(c.start_time)}
                        </TableCell>
                        <TableCell>
                          <Typography
                            component={Link}
                            to={ROUTES.contestDetail(c.id)}
                            variant="body2"
                            sx={{ ...INLINE_LINK_SX, fontWeight: 500 }}
                          >
                            {c.title}
                          </Typography>
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textSecondary }}>
                          {c.problems ? c.problems.length : '-'}
                        </TableCell>
                        <TableCell align="right">
                          <Typography
                            component={Link}
                            to={ROUTES.contestRanking(c.id)}
                            variant="caption"
                            sx={SUBTLE_LINK_SX}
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
                    ...INLINE_LINK_SX,
                    border: 0,
                    p: 0,
                    bgcolor: 'transparent',
                    cursor: 'pointer',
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
              <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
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
                        borderBottom: idx < arr.length - 1 ? `1px solid ${COLORS.borderSubtle}` : 'none',
                        '&:hover': { bgcolor: COLORS.bgSubtle },
                        '&:hover .announcement-title': { color: COLORS.link, textDecoration: 'underline' },
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{ fontFamily: 'monospace', color: COLORS.textSecondary, flexShrink: 0 }}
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
                        sx={{ color: COLORS.textPrimary, lineHeight: 1.5 }}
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

        {/* 右カラム：ランキング・対応言語・コマンド・ドキュメント */}
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          {/* レーティング上位 */}
          <Panel
            title="ランキング"
            action={
              <Typography component={Link} to={ROUTES.ranking} variant="caption" sx={INLINE_LINK_SX}>
                すべて見る
              </Typography>
            }
          >
            {loading ? (
              <LoadingSpinner size={22} py={3} />
            ) : topUsers.length === 0 ? (
              <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
                データがありません。
              </Typography>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.75rem', py: 0.75 } }}>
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
                          <TableCell align="center" sx={{ fontFamily: 'monospace', fontSize: '0.8rem', color: COLORS.textSecondary, py: 0.85 }}>
                            {idx + 1}
                          </TableCell>
                          <TableCell sx={{ py: 0.85 }}>
                            <Box
                              component={Link}
                              to={ROUTES.userProfile(u.discord_id)}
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
                                  color: isRated ? u.color_hex : COLORS.textPrimary,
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
                              color: isRated ? u.color_hex : COLORS.textMuted,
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
                    ...INLINE_LINK_SX,
                    border: 0,
                    p: 0,
                    bgcolor: 'transparent',
                    cursor: 'pointer',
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
              <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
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
                        borderBottom: isLastRow ? 'none' : `1px solid ${COLORS.borderSubtle}`,
                        borderRight: idx % 2 === 0 ? `1px solid ${COLORS.borderSubtle}` : 'none',
                        '&:hover': { bgcolor: COLORS.bgSubtle },
                      }}
                    >
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600, color: COLORS.textPrimary, fontSize: '0.82rem' }}>
                        {lang.name}
                      </Typography>
                      <Box
                        component="code"
                        sx={{
                          px: 0.6,
                          py: 0.05,
                          borderRadius: 0.75,
                          bgcolor: COLORS.bgSubtle,
                          border: `1px solid ${COLORS.border}`,
                          fontFamily: 'monospace',
                          fontSize: '0.72rem',
                          color: COLORS.textSecondary,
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
              {DISCORD_QUICK_COMMANDS.map((item) => {
                const isCopied = copiedCmd === item.cmd;
                return (
                  <Box key={item.cmd}>
                    <Typography variant="caption" sx={{ color: COLORS.textSecondary, display: 'block', mb: 0.25 }}>
                      {item.note}
                    </Typography>
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        bgcolor: COLORS.bgSubtle,
                        border: `1px solid ${COLORS.border}`,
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
                          color: COLORS.textPrimary,
                          overflowX: 'auto',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.cmd}
                      </Typography>
                      <Tooltip title={isCopied ? 'コピー済み' : 'コピー'} arrow>
                        <IconButton size="small" onClick={() => handleCopy(item.cmd)} sx={{ p: 0.4, ml: 0.5 }}>
                          {isCopied ? (
                            <CheckIcon sx={{ fontSize: 14, color: COLORS.success }} />
                          ) : (
                            <ContentCopyIcon sx={{ fontSize: 14, color: COLORS.textSecondary }} />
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
                    borderBottom: idx < arr.length - 1 ? `1px solid ${COLORS.borderSubtle}` : 'none',
                    '&:hover': { bgcolor: COLORS.bgSubtle },
                  }}
                >
                  <Typography variant="body2" sx={{ color: COLORS.link }}>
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