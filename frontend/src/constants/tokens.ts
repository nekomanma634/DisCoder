export const COLORS = {
  textPrimary: '#24292f',
  textSecondary: '#57606a',
  textMuted: '#8c959f',
  link: '#0969da',
  border: '#d0d7de',
  borderHover: '#afb8c1',
  borderSubtle: '#eaeef2',
  bgSurface: '#ffffff',
  bgSubtle: '#f6f8fa',
  bgTableHeadLegacy: '#f8f9fa',
  bgHoverButton: '#f3f4f6',
  success: '#1a7f37',
  danger: '#cf222e',
  warning: '#9a6700',
  heuristic: '#8250df',
  heuristicBg: '#fbefff',
  upsolveBg: '#ddf4ff',
} as const;

export const INLINE_LINK_SX = {
  color: COLORS.link,
  textDecoration: 'none',
  '&:hover': { textDecoration: 'underline' },
} as const;

export const SUBTLE_LINK_SX = {
  color: COLORS.textSecondary,
  textDecoration: 'none',
  '&:hover': { color: COLORS.link, textDecoration: 'underline' },
} as const;

export const ACTION_BUTTON_SX = {
  color: COLORS.textPrimary,
  borderColor: COLORS.border,
  bgcolor: COLORS.bgSurface,
  '&:hover': { bgcolor: COLORS.bgHoverButton, borderColor: COLORS.borderHover },
} as const;

export const FLAT_DIALOG_SLOT_PROPS = {
  paper: {
    elevation: 0,
    sx: {
      borderRadius: 1.5,
      border: `1px solid ${COLORS.border}`,
      overflow: 'hidden',
    },
  },
} as const;