import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Container,
  Card,
  CardContent,
  Typography,
  Box,
  CircularProgress,
  Button,
  Divider,
  Chip,
  Avatar,
  LinearProgress,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Alert,
} from '@mui/material';
import TrendingUpIcon from '@mui/icons-material/TrendingUp';
import EmojiEventsIcon from '@mui/icons-material/EmojiEvents';
import HistoryIcon from '@mui/icons-material/History';
import CheckCircleOutlinedIcon from '@mui/icons-material/CheckCircleOutlined';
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
  return d.toLocaleDateString('ja-JP', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

// 統計カード用コンポーネント
interface StatTileProps {
  label: string;
  value: string | number;
  subText: string;
  accentColor: string;
  valueColor?: string;
  icon: React.ReactNode;
}

function StatTile({ label, value, subText, accentColor, valueColor, icon }: StatTileProps) {
  return (
    <Box
      sx={{
        position: 'relative',
        p: 2.25,
        borderRadius: 2.5,
        bgcolor: '#fafbfc',
        border: '1px solid',
        borderColor: 'divider',
        borderTop: `3px solid ${accentColor}`,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        transition: 'transform 0.15s ease, box-shadow 0.15s ease',
        '&:hover': {
          transform: 'translateY(-2px)',
          boxShadow: '0 6px 18px rgba(0, 0, 0, 0.06)',
        },
      }}
    >
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 1 }}>
        <Typography variant="caption" fontWeight="bold" color="text.secondary" sx={{ letterSpacing: '0.03em' }}>
          {label}
        </Typography>
        <Box
          sx={{
            width: 30,
            height: 30,
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            bgcolor: `${accentColor}18`,
            color: accentColor,
          }}
        >
          {icon}
        </Box>
      </Box>

      <Typography
        variant="h4"
        fontWeight={800}
        sx={{
          color: valueColor || 'text.primary',
          fontFamily: '"JetBrains Mono", "Roboto Mono", monospace',
          fontVariantNumeric: 'tabular-nums',
          lineHeight: 1.15,
          my: 0.5,
        }}
      >
        {value}
      </Typography>

      <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5 }}>
        {subText}
      </Typography>
    </Box>
  );
}

// インタラクティブSVGレーティングチャート
function RatingChart({ history, maxRating }: { history: RatingHistoryItem[]; maxRating: number }) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (history.length === 0) {
    return (
      <Box
        sx={{
          py: 6,
          textAlign: 'center',
          bgcolor: '#fafbfc',
          borderRadius: 2,
          border: '1px dashed',
          borderColor: 'divider',
        }}
      >
        <Typography variant="body2" color="text.secondary">
          まだレーティング対象のコンテスト履歴がありません。
        </Typography>
      </Box>
    );
  }

  const width = 860;
  const height = 410;
  const pad = { top: 24, right: 64, bottom: 42, left: 54 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const peakRating = Math.max(...history.map((h) => h.new_rating), maxRating, 400);
  const yMax = Math.max(1200, Math.ceil((peakRating + 250) / 400) * 400);
  const yMin = 0;

  const getX = (idx: number) => {
    if (history.length === 1) return pad.left + plotW / 2;
    const innerPad = Math.min(48, plotW * 0.08);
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

  // ホバー用ヒット領域のX範囲を計算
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
          style={{ width: '100%', minWidth: 540, height: 'auto', display: 'block', userSelect: 'none' }}
          onMouseLeave={() => setHoveredIdx(null)}
        >
          <defs>
            <clipPath id="rating-plot-clip">
              <rect x={pad.left} y={pad.top} width={plotW} height={plotH} rx={8} ry={8} />
            </clipPath>
            <filter id="rating-line-shadow" x="-10%" y="-10%" width="120%" height="120%">
              <feDropShadow dx="0" dy="1.5" stdDeviation="1.5" floodColor="#000" floodOpacity="0.18" />
            </filter>
          </defs>

          {/* 色帯背景 (角丸クリップ) */}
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
                  <rect
                    x={pad.left}
                    y={yTop}
                    width={plotW}
                    height={bandHeight}
                    fill={band.bg}
                  />
                  {bandHeight >= 28 && (
                    <text
                      x={pad.left + plotW - 10}
                      y={yTop + bandHeight / 2 + 4}
                      textAnchor="end"
                      fontSize="11"
                      fontWeight="700"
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
                  strokeWidth={1.2}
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
                strokeWidth={1.5}
                strokeDasharray="6 4"
              />
            )}

            {/* ホバー時の垂直ガイドライン */}
            {activePoint && (
              <line
                x1={activePoint.x}
                y1={pad.top}
                x2={activePoint.x}
                y2={pad.top + plotH}
                stroke="#333"
                strokeOpacity={0.28}
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
            )}

            {/* 折れ線本体 */}
            {points.length > 1 && (
              <polyline
                fill="none"
                stroke="#2c3e50"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={polylineStr}
                filter="url(#rating-line-shadow)"
              />
            )}
          </g>

          {/* プロット枠線 */}
          <rect
            x={pad.left}
            y={pad.top}
            width={plotW}
            height={plotH}
            rx={8}
            ry={8}
            fill="none"
            stroke="#d0d7de"
            strokeWidth={1.2}
          />

          {/* Y軸ラベル */}
          {yTicks.map((v) => {
            const y = getY(v);
            return (
              <text
                key={`ytick-${v}`}
                x={pad.left - 10}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fontWeight="600"
                fill="#666"
                fontFamily="monospace"
              >
                {v}
              </text>
            );
          })}

          {/* 右端の MAX バッジ */}
          {maxRating > 0 && (
            <g transform={`translate(${pad.left + plotW + 6}, ${highestY})`}>
              <rect
                x={0}
                y={-10}
                width={52}
                height={20}
                rx={4}
                fill={highestTier.color}
              />
              <text
                x={26}
                y={4}
                textAnchor="middle"
                fontSize="10"
                fontWeight="700"
                fill="#fff"
                fontFamily="monospace"
              >
                MAX {maxRating}
              </text>
            </g>
          )}

          {/* 各データ点とラベル */}
          {points.map((p, idx) => {
            const isHovered = hoveredIdx === idx;
            const isLatest = idx === points.length - 1;
            const slice = getSliceBounds(idx);

            return (
              <g key={`${p.item.contest_id}-${idx}`}>
                {/* 広めの透明ホバー領域 */}
                <rect
                  x={slice.x}
                  y={pad.top}
                  width={slice.w}
                  height={plotH}
                  fill="transparent"
                  style={{ cursor: 'pointer' }}
                  onMouseEnter={() => setHoveredIdx(idx)}
                />

                {/* ホバー時・最新点のハローリング */}
                {(isHovered || (points.length === 1 && hoveredIdx === null)) && (
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={isHovered ? 12 : 10}
                    fill={p.tier.color}
                    fillOpacity={0.22}
                    style={{ pointerEvents: 'none' }}
                  />
                )}

                {/* データ点 */}
                <circle
                  cx={p.x}
                  cy={p.y}
                  r={isHovered ? 6.8 : 5.5}
                  fill={p.tier.color}
                  stroke="#fff"
                  strokeWidth={2.2}
                  style={{ pointerEvents: 'none', transition: 'r 0.12s ease' }}
                />

                {/* データが1点だけ、またはホバーされていない最新点の数値ピル */}
                {isLatest && !isHovered && (
                  <g
                    transform={`translate(${p.x}, ${p.y - 16})`}
                    style={{ pointerEvents: 'none' }}
                  >
                    <rect
                      x={-24}
                      y={-18}
                      width={48}
                      height={20}
                      rx={10}
                      fill="#ffffff"
                      stroke={p.tier.color}
                      strokeWidth={1.5}
                    />
                    <text
                      x={0}
                      y={-4}
                      textAnchor="middle"
                      fontSize="11"
                      fontWeight="800"
                      fill={p.tier.color}
                      fontFamily="monospace"
                    >
                      {p.item.new_rating}
                    </text>
                  </g>
                )}

                {/* X軸ラベル */}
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
                      fontWeight={isHovered ? '700' : '500'}
                      fill={isHovered ? '#222' : '#666'}
                      fontFamily="monospace"
                    >
                      {p.item.contest_id}
                    </text>
                    <text
                      x={p.x}
                      y={pad.top + plotH + 32}
                      textAnchor="middle"
                      fontSize="9.5"
                      fill="#999"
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

      {/* ホバー時のカスタムツールチップ */}
      {activePoint && (
        <Paper
          elevation={6}
          sx={{
            position: 'absolute',
            top: 12,
            left: activePoint.x > width * 0.55 ? 16 : undefined,
            right: activePoint.x <= width * 0.55 ? 16 : undefined,
            p: 1.75,
            minWidth: 210,
            borderRadius: 2,
            bgcolor: 'rgba(26, 32, 44, 0.94)',
            color: '#fff',
            pointerEvents: 'none',
            backdropFilter: 'blur(4px)',
            zIndex: 10,
          }}
        >
          <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.7)', display: 'block' }}>
            {formatDate(activePoint.item.rated_at)} ／ {activePoint.item.contest_id}
          </Typography>
          <Typography variant="subtitle2" fontWeight="bold" sx={{ mb: 0.75 }}>
            {activePoint.item.contest_title}
          </Typography>
          <Divider sx={{ borderColor: 'rgba(255,255,255,0.16)', my: 0.75 }} />
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', mb: 0.25 }}>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.75)' }}>
              Rating
            </Typography>
            <Box sx={{ fontFamily: 'monospace', fontWeight: 'bold' }}>
              <span style={{ fontSize: '1rem' }}>{activePoint.item.new_rating}</span>{' '}
              <span
                style={{
                  fontSize: '0.78rem',
                  color: activePoint.item.diff >= 0 ? '#68d391' : '#fc8181',
                }}
              >
                ({activePoint.item.diff >= 0 ? '+' : ''}
                {activePoint.item.diff})
              </span>
            </Box>
          </Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.25 }}>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.75)' }}>
              Performance
            </Typography>
            <Typography variant="caption" fontWeight="bold" sx={{ fontFamily: 'monospace' }}>
              {activePoint.item.performance}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="caption" sx={{ color: 'rgba(255,255,255,0.75)' }}>
              順位 / 得点
            </Typography>
            <Typography variant="caption" fontWeight="bold" sx={{ fontFamily: 'monospace' }}>
              {activePoint.item.rank}位 / {activePoint.item.participants_count}人 ({activePoint.item.score}点)
            </Typography>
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
        <CircularProgress />
      </Box>
    );
  }

  if (errorMsg || !user) {
    return (
      <Container maxWidth="lg">
        <Box sx={{ mb: 2 }}>
          <Button component={Link} to="/ranking" variant="text" size="small">
            ← ユーザーランキングへ戻る
          </Button>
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

  const ratingSubText = !isRated
    ? 'Unrated'
    : latestItem
      ? `直近変動: ${latestItem.diff >= 0 ? '+' : ''}${latestItem.diff}`
      : user.color;

  const maxRatingSubText = !isRated
    ? '記録なし'
    : user.rating === user.max_rating
      ? `${maxTier.name}（自己ベスト）`
      : `最高色: ${maxTier.name}`;

  return (
    <Container maxWidth="lg">
      <Box sx={{ mb: 2 }}>
        <Button component={Link} to="/ranking" variant="text" size="small">
          ← ユーザーランキングへ戻る
        </Button>
      </Box>

      {/* プロフィール概要 & ステータスカード */}
      <Card
        elevation={2}
        sx={{
          mb: 3,
          borderRadius: 3,
          overflow: 'hidden',
          borderTop: `5px solid ${user.color_hex || '#808080'}`,
        }}
      >
        <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
          {/* 上段：アイコン・名前 ＋ 次ランクまでの進捗 */}
          <Box
            sx={{
              display: 'flex',
              flexDirection: { xs: 'column', md: 'row' },
              justifyContent: 'space-between',
              alignItems: { xs: 'flex-start', md: 'center' },
              gap: 3,
              mb: 3,
            }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2.5 }}>
              <Avatar
                src={user.avatar_url || undefined}
                alt={user.display_name}
                sx={{
                  width: 84,
                  height: 84,
                  border: `3px solid ${user.color_hex || '#808080'}`,
                  boxShadow: `0 0 0 4px ${(user.color_hex || '#808080')}22`,
                  fontSize: '2rem',
                }}
              >
                {user.display_name.slice(0, 1).toUpperCase()}
              </Avatar>

              <Box>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.5 }}>
                  <Typography
                    variant="h4"
                    fontWeight={800}
                    sx={{ color: isRated ? user.color_hex : 'text.primary', letterSpacing: '-0.01em' }}
                  >
                    {user.display_name}
                  </Typography>
                  <Chip
                    label={user.color}
                    size="small"
                    sx={{
                      bgcolor: user.color_hex,
                      color: '#fff',
                      fontWeight: 'bold',
                      px: 0.5,
                    }}
                  />
                  {user.role === 'admin' && (
                    <Chip label="Admin" size="small" color="error" variant="outlined" />
                  )}
                  {user.role === 'staff' && (
                    <Chip label="Staff" size="small" color="warning" variant="outlined" />
                  )}
                </Box>
                <Typography variant="body2" color="text.secondary">
                  @{user.username} ／ 登録日: {formatDate(user.registered_at)}
                </Typography>
              </Box>
            </Box>

            {/* 次の色までのプログレスバー */}
            {nextTier && (
              <Box
                sx={{
                  minWidth: { xs: '100%', md: 270 },
                  p: 1.75,
                  borderRadius: 2,
                  bgcolor: '#f8f9fa',
                  border: '1px solid',
                  borderColor: 'divider',
                }}
              >
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 0.75 }}>
                  <Typography variant="caption" fontWeight="bold" color="text.secondary">
                    次の色:{' '}
                    <span style={{ color: nextTier.nextColor }}>
                      {nextTier.nextName} ({nextTier.nextMin})
                    </span>
                  </Typography>
                  <Typography variant="caption" fontWeight="bold" sx={{ fontFamily: 'monospace' }}>
                    あと {nextTier.remaining}
                  </Typography>
                </Box>
                <LinearProgress
                  variant="determinate"
                  value={nextTier.progress}
                  sx={{
                    height: 8,
                    borderRadius: 4,
                    bgcolor: '#e9ecef',
                    '& .MuiLinearProgress-bar': {
                      borderRadius: 4,
                      bgcolor: user.color_hex,
                    },
                  }}
                />
              </Box>
            )}
          </Box>

          <Divider sx={{ mb: 3 }} />

          {/* 下段：均等4列のステータスカード */}
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))' },
              gap: 2,
            }}
          >
            <StatTile
              label="レーティング"
              value={isRated ? user.rating : '-'}
              subText={ratingSubText}
              accentColor={user.color_hex || '#808080'}
              valueColor={isRated ? user.color_hex : undefined}
              icon={<TrendingUpIcon fontSize="small" />}
            />
            <StatTile
              label="最高レート"
              value={isRated ? user.max_rating : '-'}
              subText={maxRatingSubText}
              accentColor={isRated ? maxTier.color : '#9e9e9e'}
              valueColor={isRated ? maxTier.color : undefined}
              icon={<EmojiEventsIcon fontSize="small" />}
            />
            <StatTile
              label="参加回数"
              value={user.rated_matches}
              subText="Rated コンテスト"
              accentColor="#1976d2"
              icon={<HistoryIcon fontSize="small" />}
            />
            <StatTile
              label="累計AC"
              value={user.total_ac}
              subText="正解した問題数"
              accentColor="#2e7d32"
              valueColor="#2e7d32"
              icon={<CheckCircleOutlinedIcon fontSize="small" />}
            />
          </Box>
        </CardContent>
      </Card>

      {/* レーティング推移グラフ */}
      <Card elevation={2} sx={{ mb: 3, borderRadius: 3 }}>
        <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <Box
            sx={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 1,
              mb: 1,
            }}
          >
            <Typography variant="h6" fontWeight="bold">
              レーティング推移
            </Typography>
            <Typography variant="caption" color="text.secondary">
              ※ グラフ上の点にカーソルを合わせるとコンテスト詳細が表示されます
            </Typography>
          </Box>
          <Divider sx={{ mb: 2.5 }} />
          <RatingChart history={history} maxRating={user.max_rating} />
        </CardContent>
      </Card>

      {/* コンテスト履歴テーブル */}
      <Card elevation={2} sx={{ borderRadius: 3 }}>
        <CardContent sx={{ p: { xs: 2.5, md: 3.5 } }}>
          <Typography variant="h6" fontWeight="bold" gutterBottom>
            コンテスト参加履歴
          </Typography>
          <Divider sx={{ mb: 2 }} />

          {historyDesc.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
              参加済みのコンテスト履歴はありません。
            </Typography>
          ) : (
            <TableContainer component={Paper} variant="outlined" sx={{ overflowX: 'auto', borderRadius: 2 }}>
              <Table size="small">
                <TableHead sx={{ bgcolor: '#f8f9fa' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 'bold' }}>日付</TableCell>
                    <TableCell sx={{ fontWeight: 'bold' }}>コンテスト</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 'bold' }}>順位</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 'bold' }}>得点</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 'bold' }}>パフォーマンス</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 'bold' }}>新レーティング</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 'bold' }}>差分</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {historyDesc.map((h) => (
                    <TableRow key={h.contest_id} hover>
                      <TableCell sx={{ whiteSpace: 'nowrap', fontFamily: 'monospace' }}>
                        {formatDate(h.rated_at)}
                      </TableCell>
                      <TableCell>
                        <Typography
                          component={Link}
                          to={`/contests/${h.contest_id}/ranking`}
                          variant="body2"
                          color="primary"
                          sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'underline' } }}
                        >
                          {h.contest_title}
                        </Typography>
                      </TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'monospace' }}>
                        {h.rank} / {h.participants_count}
                      </TableCell>
                      <TableCell align="right" sx={{ fontFamily: 'monospace' }}>
                        {h.score}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          fontFamily: 'monospace',
                          fontWeight: 'bold',
                          color: getTierByRating(h.performance).color,
                        }}
                      >
                        {h.performance}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          fontFamily: 'monospace',
                          fontWeight: 'bold',
                          color: getTierByRating(h.new_rating).color,
                        }}
                      >
                        {h.new_rating}
                      </TableCell>
                      <TableCell
                        align="right"
                        sx={{
                          fontFamily: 'monospace',
                          fontWeight: 'bold',
                          color: h.diff > 0 ? 'success.main' : h.diff < 0 ? 'error.main' : 'text.secondary',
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
        </CardContent>
      </Card>
    </Container>
  );
}