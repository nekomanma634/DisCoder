import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Container,
  Paper,
  Typography,
  Box,
  CircularProgress,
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
import type { UserSummary } from './UserRanking';

interface RatingHistoryItem {
  contest_id: string;
  contest_title: string;
  rank: number;
  participants_count: number;
  score: number;
  performance: number;
  old_rating: number;
  new_rating: number;
  diff: number;
  rated_at: string;
}

interface UserDetail extends UserSummary {
  updated_at: string;
  history: RatingHistoryItem[];
}

const COLOR_BANDS = [
  { name: 'Gray', min: 0, max: 400, color: '#808080', bg: '#EBEBEB' },
  { name: 'Brown', min: 400, max: 800, color: '#804000', bg: '#E6D6C8' },
  { name: 'Green', min: 800, max: 1200, color: '#008000', bg: '#CBE8CB' },
  { name: 'Cyan', min: 1200, max: 1600, color: '#00C0C0', bg: '#C6EFEF' },
  { name: 'Blue', min: 1600, max: 2000, color: '#0000FF', bg: '#CCD8FF' },
  { name: 'Yellow', min: 2000, max: 2400, color: '#C0C000', bg: '#F4F2B8' },
  { name: 'Orange', min: 2400, max: 2800, color: '#FF8000', bg: '#FFE0B8' },
  { name: 'Red', min: 2800, max: 4000, color: '#FF0000', bg: '#FFD0D0' },
];

function getTierByRating(rating: number) {
  for (let i = COLOR_BANDS.length - 1; i >= 0; i--) {
    if (rating >= COLOR_BANDS[i].min) return COLOR_BANDS[i];
  }
  return COLOR_BANDS[0];
}

function getNextTierInfo(rating: number) {
  const currentIdx = COLOR_BANDS.findIndex((b) => rating >= b.min && rating < b.max);
  if (currentIdx === -1 || currentIdx >= COLOR_BANDS.length - 1) {
    return null;
  }
  const current = COLOR_BANDS[currentIdx];
  const next = COLOR_BANDS[currentIdx + 1];
  const progress = Math.min(100, Math.max(0, ((rating - current.min) / (next.min - current.min)) * 100));
  return {
    nextName: next.name,
    nextColor: next.color,
    nextMin: next.min,
    remaining: next.min - rating,
    progress,
  };
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ホーム画面と共通のフラットパネル
function Panel({
  title,
  action,
  children,
}: {
  title?: string;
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
      {title && (
        <Box
          sx={{
            px: 2,
            py: 1.1,
            bgcolor: '#f6f8fa',
            borderBottom: '1px solid #d0d7de',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#24292f' }}>
            {title}
          </Typography>
          {action}
        </Box>
      )}
      {children}
    </Paper>
  );
}

// レーティング推移SVGチャート（フラットトーン・縦長維持）
function RatingChart({ history, maxRating }: { history: RatingHistoryItem[]; maxRating: number }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (history.length === 0) {
    return (
      <Typography variant="body2" sx={{ py: 5, textAlign: 'center', color: '#57606a' }}>
        レーティング対象のコンテスト履歴はまだありません。
      </Typography>
    );
  }

  const width = 820;
  const height = 420;
  const pad = { top: 20, right: 64, bottom: 44, left: 48 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const peakRating = Math.max(...history.map((h) => h.new_rating), maxRating, 400);
  const yMax = Math.max(1200, Math.ceil((peakRating + 250) / 400) * 400);
  const yMin = 0;

  const getX = (idx: number) => {
    if (history.length === 1) return pad.left + plotW / 2;
    const innerPad = Math.min(44, plotW * 0.07);
    return pad.left + innerPad + (idx / (history.length - 1)) * (plotW - innerPad * 2);
  };

  const getY = (val: number) =>
    pad.top + plotH - ((val - yMin) / (yMax - yMin)) * plotH;

  const points = history.map((h, idx) => ({
    x: getX(idx),
    y: getY(h.new_rating),
    tier: getTierByRating(h.new_rating),
    item: h,
  }));

  const polylineStr = points.map((p) => `${p.x},${p.y}`).join(' ');
  const yTicks: number[] = [];
  for (let v = 0; v <= yMax; v += 400) {
    yTicks.push(v);
  }

  const highestY = getY(maxRating);
  const highestTier = getTierByRating(maxRating);
  const activePoint = hoveredIdx !== null ? points[hoveredIdx] : null;

  const getSliceBounds = (idx: number) => {
    if (points.length === 1) return { x: pad.left, w: plotW };
    const left = idx === 0 ? pad.left : (points[idx - 1].x + points[idx].x) / 2;
    const right = idx === points.length - 1 ? pad.left + plotW : (points[idx].x + points[idx + 1].x) / 2;
    return { x: left, w: right - left };
  };

  return (
    <Box sx={{ position: 'relative', width: '100%' }}>
      <Box sx={{ width: '100%', overflowX: 'auto' }}>
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: '100%', minWidth: 480, height: 'auto', display: 'block', userSelect: 'none' }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <clipPath id="rating-plot-clip">
              <rect x={pad.left} y={pad.top} width={plotW} height={plotH} rx={4} ry={4} />
            </clipPath>
          </defs>

          {/* 色帯背景 */}
          <g clipPath="url(#rating-plot-clip)">
            {COLOR_BANDS.map((band) => {
              const topVal = Math.min(band.max, yMax);
              const botVal = Math.max(band.min, yMin);
              if (topVal <= botVal) return null;
              const yTop = getY(topVal);
              const yBot = getY(botVal);
              const bandHeight = yBot - yTop;
              return (
                <g key={band.name}>
                  <rect x={pad.left} y={yTop} width={plotW} height={bandHeight} fill={band.bg} />
                  {bandHeight >= 28 && (
                    <text
                      x={pad.left + plotW - 10}
                      y={yTop + bandHeight / 2 + 4}
                      textAnchor="end"
                      fontSize="11"
                      fontWeight="600"
                      fill={band.color}
                      fillOpacity={0.5}
                      fontFamily="sans-serif"
                    >
                      {band.name}
                    </text>
                  )}
                </g>
              );
            })}

            {/* 水平グリッド */}
            {yTicks.map((v) => {
              const y = getY(v);
              return (
                <line
                  key={`grid-${v}`}
                  x1={pad.left}
                  y1={y}
                  x2={pad.left + plotW}
                  y2={y}
                  stroke="#ffffff"
                  strokeOpacity={0.85}
                  strokeWidth={1}
                />
              );
            })}

            {/* 最高レート (MAX) の破線 */}
            {maxRating > 0 && (
              <line
                x1={pad.left}
                y1={highestY}
                x2={pad.left + plotW}
                y2={highestY}
                stroke={highestTier.color}
                strokeOpacity={0.55}
                strokeWidth={1.25}
                strokeDasharray="5 4"
              />
            )}

            {/* ホバー時の垂直ガイドライン */}
            {activePoint && (
              <line
                x1={activePoint.x}
                y1={pad.top}
                x2={activePoint.x}
                y2={pad.top + plotH}
                stroke="#24292f"
                strokeOpacity={0.25}
                strokeWidth={1}
                strokeDasharray="3 3"
              />
            )}

            {/* 折れ線本体 */}
            {points.length > 1 && (
              <polyline
                fill="none"
                stroke="#24292f"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylineStr}
              />
            )}
          </g>

          {/* プロット外枠 */}
          <rect
            x={pad.left}
            y={pad.top}
            width={plotW}
            height={plotH}
            rx={4}
            ry={4}
            fill="none"
            stroke="#d0d7de"
            strokeWidth={1}
          />

          {/* Y軸ラベル */}
          {yTicks.map((v) => {
            const y = getY(v);
            return (
              <text
                key={`ytick-${v}`}
                x={pad.left - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="#57606a"
                fontFamily="monospace"
              >
                {v}
              </text>
            );
          })}

          {/* 右端の MAX 表示 */}
          {maxRating > 0 && (
            <g transform={`translate(${pad.left + plotW + 6}, ${highestY})`}>
              <rect x={0} y={-9} width={52} height={18} rx={3} fill={highestTier.color} />
              <text
                x={26}
                y={3.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#ffffff"
                fontFamily="monospace"
              >
                MAX {maxRating}
              </text>
            </g>
          )}

          {/* 各データ点とX軸ラベル */}
          {points.map((p, idx) => {
            const isHovered = hoveredIdx === idx;
            const isLatest = idx === points.length - 1;
            const slice = getSliceBounds(idx);

            return (
              <g key={`${p.item.contest_id}-${idx}`}>
                <rect
                  x={slice.x}
                  y={pad.top}
                  width={slice.w}
                  height={plotH}
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                />

                {isHovered && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={10}
                    fill={p.tier.color}
                    fillOpacity={0.18}
                    style={{ pointerEvents: 'none' }}
                  />
                )}

                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 6 : 4.8}
                  fill={p.tier.color}
                  stroke="#ffffff"
                  strokeWidth={1.8}
                  style={{ pointerEvents: 'none' }}
                />

                {/* 最新点の数値ラベル（ホバーしていないときのみ） */}
                {isLatest && !isHovered && (
                  <g transform={`translate(${p.x}, ${p.y - 14})`} style={{ pointerEvents: 'none' }}>
                    <rect
                      x={-22}
                      y={-16}
                      width={44}
                      height={18}
                      rx={3}
                      fill="#ffffff"
                      stroke={p.tier.color}
                      strokeWidth={1.2}
                    />
                    <text
                      x={0}
                      y={-3.5}
                      textAnchor="middle"
                      fontSize="10.5"
                      fontWeight="700"
                      fill={p.tier.color}
                      fontFamily="monospace"
                    >
                      {p.item.new_rating}
                    </text>
                  </g>
                )}

                {(points.length <= 8 ||
                  idx === 0 ||
                  idx === points.length - 1 ||
                  idx % Math.ceil(points.length / 6) === 0) && (
                  <g>
                    <text
                      x={p.x}
                      y={pad.top + plotH + 18}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight={isHovered ? '700' : '400'}
                      fill={isHovered ? '#24292f' : '#57606a'}
                      fontFamily="monospace"
                    >
                      {p.item.contest_id}
                    </text>
                    <text
                      x={p.x}
                      y={pad.top + plotH + 32}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#8c959f"
                      fontFamily="monospace"
                    >
                      {formatDate(p.item.rated_at).slice(5)}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </Box>

      {/* ホバーツールチップ（フラット白地・1px枠線） */}
      {activePoint && (
        <Paper
          variant="outlined"
          sx={{
            position: 'absolute',
            top: 12,
            left: activePoint.x > width * 0.55 ? 16 : undefined,
            right: activePoint.x <= width * 0.55 ? 16 : undefined,
            p: 1.5,
            minWidth: 210,
            borderRadius: 1.5,
            borderColor: '#d0d7de',
            bgcolor: 'rgba(255, 255, 255, 0.96)',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)',
            pointerEvents: 'none',
            zIndex: 10,
          }}
        >
          <Typography variant="caption" sx={{ fontFamily: 'monospace', color: '#57606a', display: 'block' }}>
            {formatDate(activePoint.item.rated_at)} / {activePoint.item.contest_id}
          </Typography>
          <Typography variant="body2" sx={{ fontWeight: 700, color: '#24292f', mb: 1 }}>
            {activePoint.item.contest_title}
          </Typography>
          <Box
            sx={{
              borderTop: '1px solid #eaeef2',
              pt: 0.75,
              display: 'flex',
              flexDirection: 'column',
              gap: 0.35,
            }}
          >
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Typography variant="caption" sx={{ color: '#57606a' }}>
                Rating
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>
                <span style={{ color: activePoint.tier.color, fontSize: '0.88rem' }}>
                  {activePoint.item.new_rating}
                </span>{' '}
                <span style={{ color: activePoint.item.diff >= 0 ? '#1a7f37' : '#cf222e' }}>
                  ({activePoint.item.diff >= 0 ? '+' : ''}
                  {activePoint.item.diff})
                </span>
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="caption" sx={{ color: '#57606a' }}>
                Performance
              </Typography>
              <Typography
                variant="caption"
                sx={{
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: getTierByRating(activePoint.item.performance).color,
                }}
              >
                {activePoint.item.performance}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="caption" sx={{ color: '#57606a' }}>
                順位 / 得点
              </Typography>
              <Typography variant="caption" sx={{ fontFamily: 'monospace', color: '#24292f' }}>
                {activePoint.item.rank} / {activePoint.item.participants_count} ({activePoint.item.score}点)
              </Typography>
            </Box>
          </Box>
        </Paper>
      )}
    </Box>
  );
}

export default function UserProfile() {
  const { discordId } = useParams();
  const [user, setUser] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!discordId) return;
    setLoading(true);
    setErrorMsg(null);
    const baseUrl = import.meta.env.BASE_URL;

    fetch(`${baseUrl}users/${discordId}.json?t=${Date.now()}`)
      .then((res) => {
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || contentType.includes('text/html')) {
          throw new Error('ユーザー情報が見つかりません。');
        }
        return res.json() as Promise<UserDetail>;
      })
      .then((data) => setUser(data))
      .catch((err) => {
        setUser(null);
        setErrorMsg(err instanceof Error ? err.message : '読み込みに失敗しました。');
      })
      .finally(() => setLoading(false));
  }, [discordId]);

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}>
        <CircularProgress size={26} />
      </Box>
    );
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
                      {formatDate(user.registered_at)}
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
                          {formatDate(h.rated_at)}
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