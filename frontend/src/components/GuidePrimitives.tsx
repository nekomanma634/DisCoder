import type { ReactNode } from 'react';
import { Box, Typography } from '@mui/material';
import MarkdownRenderer from '../components/MarkdownRenderer';
import { COLORS } from '../constants/tokens';

export function InlineCode({ children }: { children: ReactNode }) {
  return (
    <Box
      component="code"
      sx={{
        px: 0.75,
        py: 0.15,
        mx: 0.25,
        borderRadius: 0.75,
        bgcolor: COLORS.bgSubtle,
        border: `1px solid ${COLORS.border}`,
        fontFamily: 'monospace',
        fontSize: '0.82em',
        color: COLORS.textPrimary,
      }}
    >
      {children}
    </Box>
  );
}

export function FormulaBox({ tex }: { tex: string }) {
  return (
    <Box
      sx={{
        mt: 0.75,
        px: 1.5,
        py: 0.75,
        borderRadius: 1,
        bgcolor: COLORS.bgSubtle,
        border: `1px solid ${COLORS.border}`,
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

export interface StepItem {
  step: string;
  title: string;
  body: ReactNode;
}

export function StepList({ items }: { items: StepItem[] }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {items.map((item) => (
        <Box key={item.step} sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
          <Box
            sx={{
              width: 22,
              height: 22,
              mt: 0.15,
              borderRadius: '50%',
              border: `1px solid ${COLORS.border}`,
              bgcolor: COLORS.bgSubtle,
              color: COLORS.textPrimary,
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
            <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 0.35 }}>
              {item.title}
            </Typography>
            <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.7 }}>
              {item.body}
            </Typography>
          </Box>
        </Box>
      ))}
    </Box>
  );
}

export function CodeSpecBox({ title, code }: { title: string; code: string }) {
  return (
    <Box
      sx={{
        p: 1.5,
        borderRadius: 1,
        bgcolor: COLORS.bgSubtle,
        border: `1px solid ${COLORS.border}`,
      }}
    >
      <Typography variant="caption" sx={{ fontWeight: 700, color: COLORS.textPrimary, display: 'block', mb: 0.75 }}>
        {title}
      </Typography>
      <Box
        component="pre"
        sx={{
          m: 0,
          fontFamily: 'monospace',
          fontSize: '0.76rem',
          lineHeight: 1.6,
          color: COLORS.textPrimary,
          overflowX: 'auto',
        }}
      >
        {code}
      </Box>
    </Box>
  );
}