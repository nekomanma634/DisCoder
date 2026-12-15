import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Alert, Box, Button, Container, Typography } from '@mui/material';
import { ACTION_BUTTON_SX, COLORS } from '../constants/tokens';

interface ErrorBoundaryProps {
  children: ReactNode;
  fallbackTitle?: string;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || '予期しないエラーが発生しました。',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[ErrorBoundary]', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <Container maxWidth="md" sx={{ py: 6 }}>
        <Alert
          severity="error"
          sx={{
            borderRadius: 1.5,
            border: `1px solid ${COLORS.border}`,
            '& .MuiAlert-message': { width: '100%' },
          }}
        >
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
            {this.props.fallbackTitle ?? '画面の表示中にエラーが発生しました'}
          </Typography>
          {this.state.errorMessage && (
            <Typography
              variant="caption"
              sx={{ display: 'block', fontFamily: 'monospace', color: COLORS.textSecondary, mb: 2 }}
            >
              {this.state.errorMessage}
            </Typography>
          )}
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Button size="small" variant="outlined" onClick={this.handleReset} sx={ACTION_BUTTON_SX}>
              再試行
            </Button>
            <Button
              size="small"
              variant="outlined"
              onClick={() => window.location.reload()}
              sx={ACTION_BUTTON_SX}
            >
              ページを再読み込み
            </Button>
          </Box>
        </Alert>
      </Container>
    );
  }
}