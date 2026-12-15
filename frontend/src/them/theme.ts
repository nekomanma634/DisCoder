import { createTheme } from '@mui/material/styles';
import { COLORS } from '../constants/tokens';

export const discoderTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: COLORS.link,
    },
    text: {
      primary: COLORS.textPrimary,
      secondary: COLORS.textSecondary,
      disabled: COLORS.textMuted,
    },
    divider: COLORS.border,
    background: {
      default: COLORS.bgSubtle,
      paper: COLORS.bgSurface,
    },
    success: {
      main: COLORS.success,
    },
    error: {
      main: COLORS.danger,
    },
    warning: {
      main: COLORS.warning,
    },
  },
  shape: {
    borderRadius: 6,
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        outlined: {
          borderColor: COLORS.border,
          backgroundColor: COLORS.bgSurface,
        },
      },
    },
    MuiDialog: {
      defaultProps: {
        slotProps: {
          paper: {
            elevation: 0,
            sx: {
              borderRadius: 1.5,
              border: `1px solid ${COLORS.border}`,
              overflow: 'hidden',
            },
          },
        },
      },
    },
    MuiDialogTitle: {
      styleOverrides: {
        root: {
          backgroundColor: COLORS.bgSubtle,
        },
      },
    },
    MuiDialogContent: {
      styleOverrides: {
        dividers: {
          borderColor: COLORS.border,
        },
      },
    },
    MuiDialogActions: {
      styleOverrides: {
        root: {
          backgroundColor: COLORS.bgSubtle,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottomColor: COLORS.borderSubtle,
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
        },
      },
    },
  },
});