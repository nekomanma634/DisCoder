import { Box, TableCell, Tooltip, Typography } from '@mui/material';
import { COLORS } from '../../../constants/tokens';
import type { SolvedProblem } from '../../../types/discoder';
import { formatDateTimeYmdHms, formatNumber } from '../../../utils/format';
import { formatElapsed } from '../logic';

interface HeuristicTooltipContentProps {
  probId: string;
  ac: SolvedProblem;
  scoreMode?: string;
}

function HeuristicTooltipContent({ probId, ac, scoreMode }: HeuristicTooltipContentProps) {
  const caseEntries = ac.case_scores
    ? Object.entries(ac.case_scores).sort(([a], [b]) => a.localeCompare(b))
    : [];

  return (
    <Box sx={{ fontSize: '0.75rem', lineHeight: 1.55 }}>
      <Box sx={{ fontWeight: 700, mb: 0.25 }}>
        {probId} — {ac.is_upsolve ? '終了後提出' : '本番採用提出'}
      </Box>
      <div>得点: {formatNumber(ac.score)}</div>
      {ac.raw_score !== undefined && scoreMode !== 'absolute_max' && (
        <div>スコア合計: {formatNumber(ac.raw_score)}</div>
      )}
      {ac.submission_count !== undefined && ac.submission_count > 0 && (
        <div>有効提出回数: {ac.submission_count} 回</div>
      )}
      <div>提出時刻: {formatDateTimeYmdHms(ac.ac_time)}</div>
      {caseEntries.length > 0 && (
        <Box
          sx={{
            mt: 0.5,
            pt: 0.5,
            borderTop: '1px solid rgba(255,255,255,0.2)',
            fontFamily: 'monospace',
          }}
        >
          {caseEntries.map(([cName, val]) => (
            <div key={cName}>
              {cName}: {formatNumber(val)}
            </div>
          ))}
        </Box>
      )}
    </Box>
  );
}

interface ProblemScoreCellProps {
  probId: string;
  solved?: SolvedProblem;
  isHeuristic: boolean;
  scoreMode?: string;
  contestStartTime?: string;
}

export default function ProblemScoreCell({
  probId,
  solved,
  isHeuristic,
  scoreMode,
  contestStartTime,
}: ProblemScoreCellProps) {
  if (!solved) {
    return (
      <TableCell align="center" sx={{ py: 1.1 }}>
        <Typography variant="body2" sx={{ color: COLORS.textMuted }}>
          -
        </Typography>
      </TableCell>
    );
  }

  return (
    <TableCell align="center" sx={{ py: 1.1 }}>
      <Tooltip
        title={
          isHeuristic ? (
            <HeuristicTooltipContent probId={probId} ac={solved} scoreMode={scoreMode} />
          ) : (
            `${solved.is_upsolve ? '[終了後AC] ' : '[時間内AC] '}${formatDateTimeYmdHms(solved.ac_time)}`
          )
        }
        arrow
      >
        <Box>
          <Typography
            variant="body2"
            sx={{
              fontWeight: 700,
              fontFamily: 'monospace',
              color: solved.is_upsolve ? COLORS.link : COLORS.success,
              lineHeight: 1.3,
            }}
          >
            {formatNumber(solved.score)}
          </Typography>
          {isHeuristic && solved.raw_score !== undefined && scoreMode !== 'absolute_max' && (
            <Typography
              variant="caption"
              sx={{
                display: 'block',
                color: COLORS.textPrimary,
                fontFamily: 'monospace',
                fontSize: '0.72rem',
                lineHeight: 1.25,
              }}
            >
              score: {formatNumber(solved.raw_score)}
            </Typography>
          )}
          <Typography
            variant="caption"
            sx={{
              display: 'block',
              color: COLORS.textSecondary,
              fontFamily: 'monospace',
              fontSize: '0.72rem',
              lineHeight: 1.25,
            }}
          >
            {solved.is_upsolve
              ? `終了後 (${formatElapsed(contestStartTime, solved.ac_time, true)})`
              : formatElapsed(contestStartTime, solved.ac_time, false)}
            {isHeuristic && solved.submission_count && solved.submission_count > 1
              ? ` · ${solved.submission_count}回`
              : ''}
          </Typography>
        </Box>
      </Tooltip>
    </TableCell>
  );
}