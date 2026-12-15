import { Box, Paper, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { COLORS } from '../constants/tokens';

interface PanelProps {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
}

export default function Panel({ title, action, children }: PanelProps) {
  return (
    <Paper
      variant="outlined"
      sx={{
        borderRadius: 1.5,
        borderColor: COLORS.border,
        overflow: 'hidden',
        bgcolor: COLORS.bgSurface,
      }}
    >
      {title && (
        <Box
          sx={{
            px: 2,
            py: 1.1,
            bgcolor: COLORS.bgSubtle,
            borderBottom: `1px solid ${COLORS.border}`,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 1,
          }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700, color: COLORS.textPrimary }}>
            {title}
          </Typography>
          {action}
        </Box>
      )}
      {children}
    </Paper>
  );
}