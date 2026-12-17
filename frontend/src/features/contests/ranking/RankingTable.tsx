import { Link } from 'react-router-dom';
import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tooltip,
  Typography,
} from '@mui/material';
import { ROUTES } from '../../../constants/routes';
import { COLORS, INLINE_LINK_SX } from '../../../constants/tokens';
import type { ProblemMeta, RankingEntry, RankingMode } from '../../../types/discoder';
import { formatDateTimeYmdHms, formatNumber } from '../../../utils/format';
import { formatElapsed, type ProblemStat } from '../logic';
import ProblemScoreCell from './ProblemScoreCell';

interface RankingTableProps {
  selectedId: string;
  mode: RankingMode;
  isHeuristic: boolean;
  scoreMode?: string;
  contestStartTime?: string;
  maxScore: number | null;
  problems: ProblemMeta[];
  rankings: RankingEntry[];
  totalParticipants: number;
  problemStats: Record<string, ProblemStat>;
}

export default function RankingTable({
  selectedId,
  mode,
  isHeuristic,
  scoreMode,
  contestStartTime,
  maxScore,
  problems,
  rankings,
  totalParticipants,
  problemStats,
}: RankingTableProps) {
  return (
    <TableContainer sx={{ border: `1px solid ${COLORS.border}`, borderRadius: 1, overflowX: 'auto' }}>
      <Table size="small">
        <TableHead sx={{ bgcolor: COLORS.bgSubtle }}>
          <TableRow sx={{ '& th': { color: COLORS.textPrimary, fontWeight: 700, fontSize: '0.8rem' } }}>
            <TableCell align="center" sx={{ minWidth: 64 }}>順位</TableCell>
            <TableCell sx={{ minWidth: 160 }}>ユーザー名</TableCell>
            <TableCell
              align="center"
              sx={{ minWidth: isHeuristic ? 136 : 100, borderRight: `2px solid ${COLORS.border}` }}
            >
              {isHeuristic ? '総合得点' : '得点'}
              {isHeuristic ? (
                <Typography variant="caption" sx={{ display: 'block', color: COLORS.textSecondary, fontWeight: 400 }}>
                  {scoreMode === 'absolute_max' ? '絶対スコア' : '相対スコア'}
                </Typography>
              ) : (
                maxScore !== null && (
                  <Typography variant="caption" sx={{ display: 'block', color: COLORS.textSecondary, fontWeight: 400 }}>
                    ({formatNumber(maxScore)}点)
                  </Typography>
                )
              )}
            </TableCell>
            {problems.map((prob) => (
              <TableCell
                key={prob.id}
                align="center"
                sx={{ minWidth: isHeuristic ? 148 : 96 }}
              >
                <Tooltip title={prob.title} arrow>
                  <Typography
                    component={Link}
                    to={ROUTES.problemDetail(selectedId, prob.id)}
                    variant="caption"
                    sx={{
                      ...INLINE_LINK_SX,
                      fontWeight: 700,
                      fontFamily: 'monospace',
                      fontSize: '0.82rem',
                    }}
                  >
                    {prob.id}
                  </Typography>
                </Tooltip>
                <Typography variant="caption" sx={{ display: 'block', color: COLORS.textSecondary, fontWeight: 400 }}>
                  {isHeuristic
                    ? `提出 ${problemStats[prob.id]?.totalSubs ?? 0}回`
                    : `${formatNumber(prob.score)}点`}
                </Typography>
              </TableCell>
            ))}
          </TableRow>
        </TableHead>

        <TableBody>
          {rankings.map((entry) => (
            <TableRow key={`${mode}-${entry.rank}-${entry.user_id || entry.handle}`} hover>
              <TableCell align="center" sx={{ fontFamily: 'monospace', fontWeight: 700, py: 1.1 }}>
                {entry.rank}
              </TableCell>

              <TableCell sx={{ py: 1.1 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                  <Typography
                    variant="body2"
                    sx={{ fontWeight: entry.rank <= 3 ? 700 : 500, color: COLORS.textPrimary }}
                  >
                    {entry.handle}
                  </Typography>
                  {mode === 'upsolve' && entry.joined_after_end && (
                    <Box
                      component="span"
                      sx={{
                        px: 0.6,
                        py: 0.05,
                        borderRadius: 0.75,
                        bgcolor: COLORS.upsolveBg,
                        color: COLORS.link,
                        fontSize: '0.68rem',
                        fontWeight: 600,
                      }}
                    >
                      終了後参加
                    </Box>
                  )}
                </Box>
              </TableCell>

              <TableCell align="center" sx={{ borderRight: `2px solid ${COLORS.border}`, py: 1.1 }}>
                <Tooltip
                  title={entry.last_ac ? `最終採用提出: ${formatDateTimeYmdHms(entry.last_ac)}` : '有効提出なし'}
                  arrow
                >
                  <Box>
                    <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.link, fontFamily: 'monospace' }}>
                      {formatNumber(entry.score)}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ display: 'block', color: COLORS.textSecondary, fontFamily: 'monospace', lineHeight: 1.2 }}
                    >
                      {formatElapsed(contestStartTime, entry.last_ac, mode === 'upsolve' && entry.joined_after_end)}
                    </Typography>
                  </Box>
                </Tooltip>
              </TableCell>

              {problems.map((prob) => (
                <ProblemScoreCell
                  key={prob.id}
                  probId={prob.id}
                  solved={entry.solved?.[prob.id]}
                  isHeuristic={isHeuristic}
                  scoreMode={scoreMode}
                  contestStartTime={contestStartTime}
                />
              ))}
            </TableRow>
          ))}

          {problems.length > 0 && (
            <>
              <TableRow sx={{ bgcolor: COLORS.bgSubtle, borderTop: `2px solid ${COLORS.border}` }}>
                <TableCell
                  colSpan={3}
                  align="right"
                  sx={{
                    fontWeight: 700,
                    fontSize: '0.8rem',
                    borderRight: `2px solid ${COLORS.border}`,
                    color: COLORS.textSecondary,
                  }}
                >
                  {isHeuristic ? '有効提出者数 / 参加者数' : '正解者数 / 参加者数'}
                </TableCell>
                {problems.map((prob) => {
                  const solvedCount = problemStats[prob.id]?.count || 0;
                  const rate = totalParticipants > 0 ? Math.round((solvedCount / totalParticipants) * 100) : 0;
                  return (
                    <TableCell key={prob.id} align="center">
                      <Typography variant="caption" sx={{ fontWeight: 700, fontFamily: 'monospace', display: 'block' }}>
                        {solvedCount} / {totalParticipants}
                      </Typography>
                      <Typography variant="caption" sx={{ color: COLORS.textSecondary, fontFamily: 'monospace' }}>
                        ({rate}%)
                      </Typography>
                    </TableCell>
                  );
                })}
              </TableRow>

              {isHeuristic && (
                <TableRow sx={{ bgcolor: COLORS.bgSubtle }}>
                  <TableCell
                    colSpan={3}
                    align="right"
                    sx={{
                      fontWeight: 700,
                      fontSize: '0.8rem',
                      borderRight: `2px solid ${COLORS.border}`,
                      color: COLORS.textSecondary,
                    }}
                  >
                    最高得点 / 平均得点
                  </TableCell>
                  {problems.map((prob) => {
                    const st = problemStats[prob.id];
                    const avg = st && st.count > 0 ? Math.round(st.sumScore / st.count) : 0;
                    return (
                      <TableCell key={`${prob.id}-summary`} align="center">
                        {st && st.count > 0 ? (
                          <>
                            <Typography
                              variant="caption"
                              sx={{ fontWeight: 700, fontFamily: 'monospace', color: COLORS.success, display: 'block' }}
                            >
                              最高: {formatNumber(st.maxScore)}
                            </Typography>
                            <Typography
                              variant="caption"
                              sx={{ color: COLORS.textSecondary, fontFamily: 'monospace', display: 'block' }}
                            >
                              平均: {formatNumber(avg)}
                            </Typography>
                          </>
                        ) : (
                          <Typography variant="caption" sx={{ color: COLORS.textMuted }}>
                            -
                          </Typography>
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              )}
            </>
          )}
        </TableBody>
      </Table>
    </TableContainer>
  );
}