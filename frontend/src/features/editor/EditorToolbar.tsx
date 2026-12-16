import { Box, Button, Divider, Tooltip } from '@mui/material';
import { COLORS } from '../../constants/tokens';

export interface SnippetAction {
  label: string;
  tooltip: string;
  before: string;
  after?: string;
  placeholder?: string;
}

const TOOLBAR_GROUPS: readonly (readonly SnippetAction[])[] = [
  [
    { label: 'H3', tooltip: '見出し (###)', before: '### ', placeholder: '見出し' },
    { label: 'B', tooltip: '太字 (**...**)', before: '**', after: '**', placeholder: '強調テキスト' },
    { label: '`code`', tooltip: 'インラインコード', before: '`', after: '`', placeholder: 'code' },
  ],
  [
    { label: '$x$', tooltip: 'インライン数式 ($...$)', before: '$', after: '$', placeholder: 'N \\le 10^5' }, { label: '$$',
      tooltip: 'ディスプレイ数式 ($$...$$)',
      before: '$$\n', after: '\n$$',
      placeholder: '\\sum_{i=1}^{N} A_i',
    },
  ],
  [
    {
      label: 'Code',
      tooltip: 'コードブロック',
      before: '```text\n',
      after: '\n```',
      placeholder: 'N M\nA_1 A_2 ... A_N',
    },
    {
      label: '入出力例',
      tooltip: '入力例・出力例セットを挿入',
      before: '### 入力例\n\n```text\n',
      after: '\n```\n\n### 出力例\n\n```text\n0\n```\n',
      placeholder: '1 2',
    },
    {
      label: '表',
      tooltip: 'Markdown テーブルを挿入',
      before: '| 項目 | 内容 |\n| :--- | :--- |\n| ',
      after: ' | 値 |\n',
      placeholder: 'キー',
    },
  ],
];

interface EditorToolbarProps {
  onInsert: (action: SnippetAction) => void;
  onResetTemplate: () => void;
}

export default function EditorToolbar({ onInsert, onResetTemplate }: EditorToolbarProps) {
  return (
    <Box
      sx={{
        px: 1.5,
        py: 0.75,
        bgcolor: COLORS.bgSubtle,
        borderBottom: `1px solid ${COLORS.border}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: 0.75,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
        {TOOLBAR_GROUPS.map((group, gIdx) => (
          <Box key={gIdx} sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            {gIdx > 0 && <Divider orientation="vertical" flexItem sx={{ mx: 0.5 }} />}
            {group.map((action) => (
              <Tooltip key={action.label} title={action.tooltip} arrow>
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => onInsert(action)}
                  sx={{
                    minWidth: 0,
                    px: 1,
                    py: 0.25,
                    fontSize: '0.75rem',
                    fontFamily: 'monospace',
                    fontWeight: 600,
                    color: COLORS.textPrimary,
                    borderColor: COLORS.border,
                    bgcolor: COLORS.bgSurface,
                    textTransform: 'none',
                    '&:hover': { bgcolor: COLORS.bgHoverButton, borderColor: COLORS.borderHover },
                  }}
                >
                  {action.label}
                </Button>
              </Tooltip>
            ))}
          </Box>
        ))}
      </Box>

      <Tooltip title="現在モードの標準テンプレートで本文を上書きします" arrow>
        <Button
          size="small"
          onClick={onResetTemplate}
          sx={{
            fontSize: '0.75rem',
            color: COLORS.textSecondary,
            textTransform: 'none',
            py: 0.25,
            '&:hover': { color: COLORS.link, bgcolor: 'transparent', textDecoration: 'underline' },
          }}
        >
          テンプレートを適用
        </Button>
      </Tooltip>
    </Box>
  );
}