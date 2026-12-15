import { Box, Paper, Typography } from '@mui/material';
import type { ReactNode } from 'react';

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