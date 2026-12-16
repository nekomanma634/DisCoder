import { useState } from 'react';
import { Box, Button, Chip, Divider, Tab, Tabs, Typography } from '@mui/material';
import MarkdownRenderer from '../../components/MarkdownRenderer';
import { COLORS } from '../../constants/tokens';
import { formatBackendDateTime } from './logic';
import type { EditorDraft, PreviewTab } from './types';

interface PreviewPaneProps {
  draft: EditorDraft;
  markdownOutput: string;
  configJson: string | null;
}

export default function PreviewPane({ draft, markdownOutput, configJson }: PreviewPaneProps) {
  const [tab, setTab] = useState<PreviewTab>('rendered');
  const [copiedKey, setCopiedKey] = useState<'md' | 'config' | null>(null);

  const effectiveTab: PreviewTab = tab === 'config' && configJson === null ? 'rendered' : tab;

  const handleCopy = async (text: string, key: 'md' | 'config') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // クリップボード非対応環境では無視
    }
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 520 }}>
      <Box
        sx={{
          px: 1.5,
          bgcolor: COLORS.bgSubtle,
          borderBottom: `1px solid ${COLORS.border}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 42,
        }}
      >
        <Tabs
          value={effectiveTab}
          onChange={(_, val: PreviewTab) => setTab(val)}
          sx={{
            minHeight: 42,
            '& .MuiTab-root': {
              minHeight: 42,
              py: 0.5,
              px: 1.5,
              fontSize: '0.8rem',
              textTransform: 'none',
            },
          }}
        >
          <Tab value="rendered" label="プレビュー" />
          <Tab value="markdown" label="出力 .md" />
          {configJson !== null && <Tab value="config" label="config.json" />}
        </Tabs>

        {effectiveTab === 'markdown' && (
          <Button
            size="small"
            onClick={() => void handleCopy(markdownOutput, 'md')}
            sx={{ fontSize: '0.75rem', textTransform: 'none' }}
          >
            {copiedKey === 'md' ? 'コピーしました' : '.md をコピー'}
          </Button>
        )}

        {effectiveTab === 'config' && configJson !== null && (
          <Button
            size="small"
            onClick={() => void handleCopy(configJson, 'config')}
            sx={{ fontSize: '0.75rem', textTransform: 'none' }}
          >
            {copiedKey === 'config' ? 'コピーしました' : 'JSON をコピー'}
          </Button>
        )}
      </Box>

      <Box sx={{ p: 2.5, flexGrow: 1, overflowY: 'auto', bgcolor: COLORS.bgSurface }}>
        {effectiveTab === 'rendered' && (
          <Box>
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', mb: 0.75 }}>
                <Typography variant="h5" sx={{ fontWeight: 700, color: COLORS.textPrimary }}>
                  {draft.title.trim() || '（無題）'}
                </Typography>
                {draft.id.trim() && (
                  <Chip
                    size="small"
                    label={draft.id.trim()}
                    sx={{ fontFamily: 'monospace', fontSize: '0.75rem' }}
                  />
                )}
              </Box>

              {draft.mode === 'contest' ? (
                <Typography variant="body2" sx={{ color: COLORS.textSecondary }}>
                  種別: {draft.contestType === 'heuristic' ? 'ヒューリスティック' : 'アルゴリズム'} / 開催期間:{' '}
                  {formatBackendDateTime(draft.startTimeLocal) || '未設定'} 〜{' '}
                  {formatBackendDateTime(draft.endTimeLocal) || '未設定'} (JST)
                </Typography>
              ) : (
                <Typography variant="body2" sx={{ color: COLORS.textSecondary }}>
                  実行時間制限: {draft.timeLimit} sec / メモリ制限: {draft.memoryLimit} MB
                  {draft.mode === 'problem_algo'
                    ? ` / 配点: ${draft.score} 点`
                    : ` / 集計方式: ${draft.scoreMode}`}
                </Typography>
              )}
            </Box>

            <Divider sx={{ mb: 2 }} />
            <MarkdownRenderer content={draft.body} />
          </Box>
        )}

        {effectiveTab === 'markdown' && (
          <Box
            component="pre"
            sx={{
              m: 0,
              p: 2,
              borderRadius: 1,
              bgcolor: COLORS.bgSubtle,
              border: `1px solid ${COLORS.border}`,
              fontFamily: 'monospace',
              fontSize: '0.82rem',
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
              wordBreak: 'break-word',
              color: COLORS.textPrimary,
            }}
          >
            {markdownOutput}
          </Box>
        )}

        {effectiveTab === 'config' && configJson !== null && (
          <Box
            component="pre"
            sx={{
              m: 0,
              p: 2,
              borderRadius: 1,
              bgcolor: COLORS.bgSubtle,
              border: `1px solid ${COLORS.border}`,
              fontFamily: 'monospace',
              fontSize: '0.85rem',
              lineHeight: 1.6,
              whiteSpace: 'pre-wrap',
              color: COLORS.textPrimary,
            }}
          >
            {configJson}
          </Box>
        )}
      </Box>
    </Box>
  );
}