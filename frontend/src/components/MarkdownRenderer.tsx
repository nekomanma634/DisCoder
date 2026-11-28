import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css'; // 数式用のCSS
import { Typography, Box, Paper, Divider } from '@mui/material';

interface MarkdownRendererProps {
  content: string;
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  return (
    <Box sx={{
      '& .katex-display': { margin: '1em 0', overflowX: 'auto', overflowY: 'hidden' }, // 数式のスクロール対応
    }}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={{
          // Markdownの要素をMUIコンポーネントにマッピング
          h3: ({ node, ...props }) => (
            <Box sx={{ mt: 4, mb: 2 }}>
              <Typography variant="h6" fontWeight="bold" {...props} />
              <Divider sx={{ mt: 1 }} />
            </Box>
          ),
          h4: ({ node, ...props }) => (
            <Typography variant="subtitle1" fontWeight="bold" sx={{ mt: 3, mb: 1 }} {...props} />
          ),
          p: ({ node, ...props }) => (
            <Typography variant="body1" paragraph sx={{ lineHeight: 1.8 }} {...props} />
          ),
          // インラインコードとコードブロックのスタイル分け
          code: ({ node, inline, className, children, ...props }: any) => {
            if (inline) {
              return (
                <Box component="code" sx={{
                  bgcolor: 'rgba(0, 0, 0, 0.04)',
                  px: 0.5, py: 0.2, borderRadius: 1, fontFamily: 'monospace', color: '#c7254e'
                }} {...props}>
                  {children}
                </Box>
              );
            }
            return (
              <Paper variant="outlined" sx={{ p: 2, bgcolor: '#f8f9fa', overflowX: 'auto', mb: 2 }}>
                <Box component="code" sx={{ fontFamily: 'monospace', whiteSpace: 'pre' }} {...props}>
                  {children}
                </Box>
              </Paper>
            );
          },
          ul: ({ node, ...props }) => <Box component="ul" sx={{ pl: 3, mb: 2 }} {...props} />,
          li: ({ node, ...props }) => (
            <Typography component="li" variant="body1" sx={{ mb: 0.5, lineHeight: 1.8 }} {...props} />
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </Box>
  );
}