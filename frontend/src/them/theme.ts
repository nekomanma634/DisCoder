import { createTheme } from '@mui/material/styles';
import { COLORS } from '../constants/tokens';

export const discoderTheme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#2C3E50' },
    secondary: { main: '#3498DB' },
    background: {
      default: '#F5F7FA',
      paper: COLORS.bgSurface,
    },
    text: {
      primary: COLORS.textPrimary,
      secondary: COLORS.textSecondary,
      disabled: COLORS.textMuted,
    },
    divider: COLORS.border,
  },
  typography: {
    fontFamily:
      '"Helvetica Neue", Arial, "Hiragino Kaku Gothic ProN", "Hiragino Sans", Meiryo, sans-serif',
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        outlined: {
          borderColor: COLORS.border,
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
  },
});