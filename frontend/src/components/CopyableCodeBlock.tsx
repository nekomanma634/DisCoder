import { useState } from 'react';
import { Box, Button, Tooltip } from '@mui/material';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import CheckIcon from '@mui/icons-material/Check';

interface CopyableCodeBlockProps {
  /** 画面に表示する文字列 */
  code: string;
  /** クリップボードにコピーする文字列（省略時は code をそのままコピー） */
  copyText?: string;
  /** 配色テーマ（Markdown内の入出力例は light、コマンド欄は dark など） */
  variant?: 'light' | 'dark';
}

export default function CopyableCodeBlock({
  code,
  copyText,
  variant = 'light',
}: CopyableCodeBlockProps) {
  const [copied, setCopied] = useState(false);

  const textToCopy = copyText ?? code;
  const isDark = variant === 'dark';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      // HTTP環境などで Clipboard API が使えない場合のフォールバック
      const textarea = document.createElement('textarea');
      textarea.value = textToCopy;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
    }

    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <Box
      sx={{
        position: 'relative',
        my: 1.5,
        borderRadius: 1,
        bgcolor: isDark ? '#1e1e1e' : '#f6f8fa',
        border: '1px solid',
        borderColor: isDark ? '#333333' : '#d0d7de',
        overflow: 'hidden',
      }}
    >
      <Box
        sx={{
          position: 'absolute',
          top: 8,
          right: 8,
          zIndex: 1,
        }}
      >
        <Tooltip title={copied ? 'コピーしました' : 'コピー'} arrow>
          <Button
            size="small"
            variant="outlined"
            onClick={handleCopy}
            startIcon={
              copied ? (
                <CheckIcon sx={{ fontSize: '14px !important' }} />
              ) : (
                <ContentCopyIcon sx={{ fontSize: '14px !important' }} />
              )
            }
            sx={{
              minWidth: 'auto',
              px: 1,
              py: 0.25,
              fontSize: '0.72rem',
              lineHeight: 1.4,
              textTransform: 'none',
              bgcolor: isDark ? '#2d2d2d' : '#ffffff',
              color: copied
                ? isDark
                  ? '#81c784'
                  : '#1a7f37'
                : isDark
                  ? '#e0e0e0'
                  : '#57606a',
              borderColor: copied
                ? isDark
                  ? '#81c784'
                  : '#1a7f37'
                : isDark
                  ? 'rgba(255,255,255,0.22)'
                  : '#d0d7de',
              '&:hover': {
                bgcolor: isDark ? '#3a3a3a' : '#f3f4f6',
                borderColor: isDark ? '#ffffff' : '#afb8c1',
              },
            }}
          >
            {copied ? 'コピー済み' : 'コピー'}
          </Button>
        </Tooltip>
      </Box>

      <Box
        component="pre"
        sx={{
          m: 0,
          p: 1.75,
          pr: 11, // 右上のコピーボタンと文字が重ならないように余白を確保
          overflowX: 'auto',
          fontFamily: 'monospace',
          fontSize: '0.9rem',
          lineHeight: 1.6,
          color: isDark ? '#ffffff' : '#24292f',
        }}
      >
        <code>{code}</code>
      </Box>
    </Box>
  );
}