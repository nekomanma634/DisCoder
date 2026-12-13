import { isValidElement, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkBreaks from 'remark-breaks';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import { Box } from '@mui/material';
import CopyableCodeBlock from './CopyableCodeBlock';

interface MarkdownRendererProps {
  content: string;
}

// ReactNode 配下からプレーンテキストを再帰的に抽出する
function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

export default function MarkdownRenderer({ content }: MarkdownRendererProps) {
  return (
    <Box
      sx={{
        lineHeight: 1.8,
        '& h1, & h2, & h3': { mt: 3, mb: 1.5, fontWeight: 'bold' },
        '& p': { my: 1.5 },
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
        components={{
          pre({ children }) {
            // Markdownパーサが末尾に自動付与する1改行だけ除去して表示・コピーを揃える
            const rawText = extractText(children).replace(/\n$/, '');
            return <CopyableCodeBlock code={rawText} variant="light" />;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </Box>
  );
}