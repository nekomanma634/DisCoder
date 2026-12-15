import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import LoadingSpinner from '../../components/LoadingSpinner';
import Panel from '../../components/Panel';
import { COLORS, INLINE_LINK_SX } from '../../constants/tokens';
import type { LanguageEntry } from '../../types/discoder';
import {
  DISCORD_QUICK_COMMANDS,
  DOCUMENT_LINKS,
  type GuideKey,
} from '../guides/data/guideData';

interface LanguagesPanelProps {
  languages: LanguageEntry[];
  loading: boolean;
  onOpenLanguages: () => void;
}

export function LanguagesPanel({ languages, loading, onOpenLanguages }: LanguagesPanelProps) {
  return (
    <Panel
      title={`対応言語 (${languages.length})`}
      action={
        languages.length > 0 ? (
          <Typography
            component="button"
            type="button"
            onClick={onOpenLanguages}
            variant="caption"
            sx={{
              ...INLINE_LINK_SX,
              border: 0,
              p: 0,
              bgcolor: 'transparent',
              cursor: 'pointer',
            }}
          >
            詳細
          </Typography>
        ) : undefined
      }
    >
      {loading ? (
        <LoadingSpinner size={20} py={2.5} />
      ) : languages.length === 0 ? (
        <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
          対応言語情報がありません。
        </Typography>
      ) : (
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          {languages.map((lang, idx) => {
            const isLastRow = idx >= languages.length - (languages.length % 2 === 0 ? 2 : 1);
            return (
              <Box
                key={lang.ext}
                onClick={onOpenLanguages}
                sx={{
                  px: 1.5,
                  py: 0.9,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 0.75,
                  cursor: 'pointer',
                  borderBottom: isLastRow ? 'none' : `1px solid ${COLORS.borderSubtle}`,
                  borderRight: idx % 2 === 0 ? `1px solid ${COLORS.borderSubtle}` : 'none',
                  '&:hover': { bgcolor: COLORS.bgSubtle },
                }}
              >
                <Typography variant="body2" noWrap sx={{ fontWeight: 600, color: COLORS.textPrimary, fontSize: '0.82rem' }}>
                  {lang.name}
                </Typography>
                <Box
                  component="code"
                  sx={{
                    px: 0.6,
                    py: 0.05,
                    borderRadius: 0.75,
                    bgcolor: COLORS.bgSubtle,
                    border: `1px solid ${COLORS.border}`,
                    fontFamily: 'monospace',
                    fontSize: '0.72rem',
                    color: COLORS.textSecondary,
                    flexShrink: 0,
                  }}
                >
                  {lang.ext}
                </Box>
              </Box>
            );
          })}
        </Box>
      )}
    </Panel>
  );
}

interface QuickCommandsPanelProps {
  copiedCmd: string | null;
  onCopy: (cmd: string) => void;
}

export function QuickCommandsPanel({ copiedCmd, onCopy }: QuickCommandsPanelProps) {
  return (
    <Panel title="Discord コマンド">
      <Box sx={{ p: 1.75, display: 'flex', flexDirection: 'column', gap: 1.25 }}>
        {DISCORD_QUICK_COMMANDS.map((item) => {
          const isCopied = copiedCmd === item.cmd;
          return (
            <Box key={item.cmd}>
              <Typography variant="caption" sx={{ color: COLORS.textSecondary, display: 'block', mb: 0.25 }}>
                {item.note}
              </Typography>
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  bgcolor: COLORS.bgSubtle,
                  border: `1px solid ${COLORS.border}`,
                  borderRadius: 1,
                  pl: 1,
                  pr: 0.5,
                  py: 0.25,
                }}
              >
                <Typography
                  variant="caption"
                  sx={{
                    fontFamily: 'monospace',
                    color: COLORS.textPrimary,
                    overflowX: 'auto',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {item.cmd}
                </Typography>
                <Tooltip title={isCopied ? 'コピー済み' : 'コピー'} arrow>
                  <IconButton size="small" onClick={() => onCopy(item.cmd)} sx={{ p: 0.4, ml: 0.5 }}>
                    {isCopied ? (
                      <CheckIcon sx={{ fontSize: 14, color: COLORS.success }} />
                    ) : (
                      <ContentCopyIcon sx={{ fontSize: 14, color: COLORS.textSecondary }} />
                    )}
                  </IconButton>
                </Tooltip>
              </Box>
            </Box>
          );
        })}
      </Box>
    </Panel>
  );
}

interface DocumentsPanelProps {
  onOpenGuide: (key: Exclude<GuideKey, null>) => void;
}

export function DocumentsPanel({ onOpenGuide }: DocumentsPanelProps) {
  return (
    <Panel title="ドキュメント">
      <Box sx={{ py: 0.75 }}>
        {DOCUMENT_LINKS.map((link, idx, arr) => (
          <Box
            key={link.key}
            onClick={() => onOpenGuide(link.key)}
            sx={{
              px: 2,
              py: 1,
              cursor: 'pointer',
              borderBottom: idx < arr.length - 1 ? `1px solid ${COLORS.borderSubtle}` : 'none',
              '&:hover': { bgcolor: COLORS.bgSubtle },
            }}
          >
            <Typography variant="body2" sx={{ color: COLORS.link }}>
              {link.label}
            </Typography>
          </Box>
        ))}
      </Box>
    </Panel>
  );
}