import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkBreaks from 'remark-breaks';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Box } from '@mui/material';

interface MarkdownRendererProps {
  content: string;
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  return (
    <Box
      sx={{
        lineHeight: 1.8,
        '& h1, & h2, & h3': { mt: 3, mb: 1.5, fontWeight: 'bold' },
        '& p': { my: 1.5 },
        '& pre': {
          p: 2,
          my: 1.5,
          bgcolor: '#f8f9fa',
          border: '1px solid #e0e0e0',
          borderRadius: 1,
          overflowX: 'auto',
          fontFamily: 'monospace',
        },
        '& code': {
          fontFamily: 'monospace',
        },
        '& :not(pre) > code': {
          px: 0.6,
          py: 0.2,
          bgcolor: '#f1f3f5',
          borderRadius: 0.5,
          fontSize: '0.9em',
        },
      }}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath, remarkBreaks]}
        rehypePlugins={[rehypeRaw, rehypeKatex]}
      >
        {content}
      </ReactMarkdown>
    </Box>
  );
}