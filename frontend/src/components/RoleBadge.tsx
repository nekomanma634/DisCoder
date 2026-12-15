import { Box, Chip } from '@mui/material';
import { COLORS } from '../constants/tokens';

interface RoleBadgeProps {
  role?: string;
  variant?: 'chip' | 'tag';
}

const ROLE_CONFIG = {
  admin: { label: 'Admin', chipColor: 'error' as const, hex: COLORS.danger },
  staff: { label: 'Staff', chipColor: 'warning' as const, hex: COLORS.warning },
} as const;

export default function RoleBadge({ role, variant = 'chip' }: RoleBadgeProps) {
  if (role !== 'admin' && role !== 'staff') return null;
  const cfg = ROLE_CONFIG[role];

  if (variant === 'tag') {
    return (
      <Box
        component="span"
        sx={{
          px: 0.7,
          py: 0.05,
          borderRadius: 0.75,
          border: '1px solid',
          borderColor: cfg.hex,
          color: cfg.hex,
          fontSize: '0.68rem',
          fontWeight: 600,
          lineHeight: 1.4,
        }}
      >
        {cfg.label}
      </Box>
    );
  }

  return (
    <Chip
      label={cfg.label}
      size="small"
      color={cfg.chipColor}
      variant="outlined"
      sx={{ height: 18, fontSize: '0.68rem' }}
    />
  );
}