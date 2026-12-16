import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent, KeyboardEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  Container,
  Paper,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { COLORS } from '../constants/tokens';
import EditorToolbar from '../features/editor/EditorToolbar';
import type { SnippetAction } from '../features/editor/EditorToolbar';
import MetadataForm from '../features/editor/MetadataForm';
import PreviewPane from '../features/editor/PreviewPane';
import {
  buildDiscordCommandHint,
  buildMarkdownDocument,
  buildMarkdownFilename,
  buildProblemConfigJson,
  createInitialDraft,
  DEFAULT_BODIES,
  EDITOR_STORAGE_KEY,
  validateDraft,
} from '../features/editor/logic';
import type { ContestTypeOption, EditorDraft, EditorMode, ViewLayout } from '../features/editor/types';

function loadSavedDraft(): EditorDraft {
  const initial = createInitialDraft();
  try {
    const raw = window.localStorage.getItem(EDITOR_STORAGE_KEY);
    if (!raw) return initial;
    const parsed = JSON.parse(raw) as Partial<EditorDraft>;
    return { ...initial, ...parsed };
  } catch {
    return initial;
  }
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

/** 既存のフロントマター付き .md を読み込んで下書きへ反映する */
function parseImportedMarkdown(raw: string, current: EditorDraft): EditorDraft {
  const normalized = raw.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!match) {
    return { ...current, body: normalized };
  }

  const meta: Record<string, string> = {};
  for (const line of match[1].split('\n')) {
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const val = line.slice(idx + 1).trim();
    if (key) meta[key] = val;
  }

  const next: EditorDraft = {
    ...current,
    body: match[2].replace(/^\n+/, ''),
  };

  if (meta.id) next.id = meta.id;
  if (meta.title) next.title = meta.title;

  if (meta.type === 'contest') {
    next.mode = 'contest';
    if (meta.contest_type === 'heuristic' || meta.heuristic === 'true') {
      next.contestType = 'heuristic';
    } else if (meta.contest_type === 'algorithm') {
      next.contestType = 'algorithm';
    }
    const toLocal = (v?: string) => {
      if (!v) return '';
      const s = v.replace(/\//g, '-').replace(' ', 'T');
      return s.length >= 16 ? s.slice(0, 16) : s;
    };
    if (meta.start_time) next.startTimeLocal = toLocal(meta.start_time);
    if (meta.end_time) next.endTimeLocal = toLocal(meta.end_time);
  } else if (meta.type === 'problem') {
    next.mode = current.mode === 'problem_heuristic' ? 'problem_heuristic' : 'problem_algo';
    if (meta.contestid) next.contestId = meta.contestid;
    const score = Number(meta.score);
    if (Number.isFinite(score) && score > 0) next.score = score;
    const tl = Number(meta.time_limit);
    if (Number.isFinite(tl) && tl > 0) next.timeLimit = tl;
    const ml = Number(meta.memory_limit);
    if (Number.isFinite(ml) && ml > 0) next.memoryLimit = ml;
  }

  return next;
}

export default function MarkdownEditor() {
  const [draft, setDraft] = useState<EditorDraft>(loadSavedDraft);
  const [layout, setLayout] = useState<ViewLayout>('split');
  const [copiedCmd, setCopiedCmd] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(EDITOR_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ストレージ制限時は無視
    }
  }, [draft]);

  const markdownOutput = useMemo(() => buildMarkdownDocument(draft), [draft]);
  const configJson = useMemo(() => buildProblemConfigJson(draft), [draft]);
  const issues = useMemo(() => validateDraft(draft), [draft]);
  const commandHint = useMemo(() => buildDiscordCommandHint(draft), [draft]);

  const handleFieldChange = <K extends keyof EditorDraft>(key: K, value: EditorDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleModeChange = (nextMode: EditorMode) => {
    setDraft((prev) => {
      const isDefaultBody =
        prev.body.trim() === '' || prev.body.trim() === DEFAULT_BODIES[prev.mode].trim();
      const next: EditorDraft = {
        ...prev,
        mode: nextMode,
        body: isDefaultBody ? DEFAULT_BODIES[nextMode] : prev.body,
      };
      if (nextMode === 'contest' && prev.id === 'dbc001_a') {
        next.id = 'dbc001';
        next.title = 'Discoder Beginner Contest 001';
      } else if (nextMode === 'problem_heuristic' && (prev.id === 'dbc001_a' || prev.id === 'dbc001')) {
        next.id = 'dhc001_a';
        next.title = '経路最適化';
      } else if (nextMode === 'problem_algo' && (prev.id === 'dbc001' || prev.id === 'dhc001_a')) {
        next.id = 'dbc001_a';
        next.title = 'はじめての足し算';
      }
      if (nextMode === 'contest' && !next.contestType) {
        next.contestType = 'algorithm' as ContestTypeOption;
      }
      return next;
    });
  };

  const handleInsertSnippet = (action: SnippetAction) => {
    const el = textareaRef.current;
    if (!el) {
      const fallback = `${action.before}${action.placeholder ?? ''}${action.after ?? ''}`;
      handleFieldChange('body', `${draft.body}\n${fallback}`);
      return;
    }

    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = draft.body.slice(start, end);
    const inner = selected || action.placeholder || '';
    const after = action.after ?? '';
    const inserted = `${action.before}${inner}${after}`;
    const nextBody = draft.body.slice(0, start) + inserted + draft.body.slice(end);

    handleFieldChange('body', nextBody);

    const nextSelStart = start + action.before.length;
    const nextSelEnd = nextSelStart + inner.length;
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextSelStart, nextSelEnd);
    });
  };

  const handleTextareaKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    const el = e.currentTarget;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const nextBody = `${draft.body.slice(0, start)}  ${draft.body.slice(end)}`;
    handleFieldChange('body', nextBody);
    window.requestAnimationFrame(() => {
      el.setSelectionRange(start + 2, start + 2);
    });
  };

  const handleResetTemplate = () => {
    handleFieldChange('body', DEFAULT_BODIES[draft.mode]);
  };

  const handleImportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => parseImportedMarkdown(reader.result as string, prev));
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  };

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(commandHint.command);
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // クリップボード非対応環境では無視
    }
  };

  return (
    <Container maxWidth="xl">
      <Stack spacing={2.5}>
        {/* ヘッダーとアクションバー */}
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5,
          }}
        >
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 700, color: COLORS.textPrimary }}>
              Markdown エディター
            </Typography>
            <Typography variant="body2" sx={{ color: COLORS.textSecondary }}>
              問題文（statement.md / config.json）およびコンテスト概要（contest.md）を作成・プレビューできます
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
            <input
              ref={fileInputRef}
              type="file"
              accept=".md,text/markdown,text/plain"
              style={{ display: 'none' }}
              onChange={handleImportFile}
            />

            <Button
              size="small"
              variant="outlined"
              onClick={() => fileInputRef.current?.click()}
              sx={{ textTransform: 'none' }}
            >
              既存 .md を読込
            </Button>

            <Button
              size="small"
              variant="contained"
              onClick={() =>
                downloadTextFile(buildMarkdownFilename(draft), markdownOutput, 'text/markdown;charset=utf-8')
              }
              sx={{ textTransform: 'none' }}
            >
              .md をダウンロード
            </Button>

            {configJson !== null && (
              <Button
                size="small"
                variant="outlined"
                onClick={() => downloadTextFile('config.json', configJson, 'application/json;charset=utf-8')}
                sx={{ textTransform: 'none' }}
              >
                config.json を保存
              </Button>
            )}

            <ToggleButtonGroup
              size="small"
              exclusive
              value={layout}
              onChange={(_, val: ViewLayout | null) => {
                if (val) setLayout(val);
              }}
            >
              <ToggleButton value="edit" sx={{ textTransform: 'none', px: 1.25 }}>
                編集
              </ToggleButton>
              <ToggleButton value="split" sx={{ textTransform: 'none', px: 1.25 }}>
                分割
              </ToggleButton>
              <ToggleButton value="preview" sx={{ textTransform: 'none', px: 1.25 }}>
                プレビュー
              </ToggleButton>
            </ToggleButtonGroup>
          </Box>
        </Box>

        {/* メタデータフォーム */}
        <MetadataForm draft={draft} onModeChange={handleModeChange} onChange={handleFieldChange} />

        {/* バリデーション警告 */}
        {issues.length > 0 && (
          <Alert severity="warning" sx={{ py: 0.5 }}>
            <Box component="ul" sx={{ m: 0, pl: 2 }}>
              {issues.map((issue) => (
                <li key={`${issue.field}-${issue.message}`}>{issue.message}</li>
              ))}
            </Box>
          </Alert>
        )}

        {/* メイン 2 ペイン領域 */}
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns:
              layout === 'split' ? { xs: '1fr', lg: '1fr 1fr' } : '1fr',
            gap: 2,
            alignItems: 'stretch',
          }}
        >
          {layout !== 'preview' && (
            <Paper
              variant="outlined"
              sx={{
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                borderColor: COLORS.border,
                bgcolor: COLORS.bgSurface,
                minHeight: 520,
              }}
            >
              <EditorToolbar
                onInsert={handleInsertSnippet}
                onResetTemplate={handleResetTemplate}
              />
              <Box
                component="textarea"
                ref={textareaRef}
                value={draft.body}
                onChange={(e: ChangeEvent<HTMLTextAreaElement>) =>
                  handleFieldChange('body', e.target.value)
                }
                onKeyDown={handleTextareaKeyDown}
                spellCheck={false}
                placeholder="ここに問題文またはコンテスト概要を Markdown / KaTeX で記述してください..."
                sx={{
                  flexGrow: 1,
                  width: '100%',
                  minHeight: 480,
                  p: 2,
                  border: 0,
                  outline: 'none',
                  resize: 'vertical',
                  fontFamily: '"Cascadia Code", "JetBrains Mono", Consolas, monospace',
                  fontSize: '0.9rem',
                  lineHeight: 1.65,
                  color: COLORS.textPrimary,
                  bgcolor: COLORS.bgSurface,
                  boxSizing: 'border-box',
                }}
              />
            </Paper>
          )}

          {layout !== 'edit' && (
            <Paper
              variant="outlined"
              sx={{
                overflow: 'hidden',
                borderColor: COLORS.border,
                bgcolor: COLORS.bgSurface,
              }}
            >
              <PreviewPane
                draft={draft}
                markdownOutput={markdownOutput}
                configJson={configJson}
              />
            </Paper>
          )}
        </Box>

        {/* Discord 登録コマンドヒント */}
        <Paper
          variant="outlined"
          sx={{
            p: 1.75,
            bgcolor: COLORS.bgSubtle,
            borderColor: COLORS.border,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" sx={{ color: COLORS.textSecondary, display: 'block', mb: 0.25 }}>
              {commandHint.label}
            </Typography>
            <Typography
              variant="body2"
              sx={{
                fontFamily: 'monospace',
                color: COLORS.textPrimary,
                wordBreak: 'break-all',
              }}
            >
              {commandHint.command}
            </Typography>
          </Box>

          <Button
            size="small"
            variant="outlined"
            onClick={() => void handleCopyCommand()}
            sx={{ textTransform: 'none', flexShrink: 0, bgcolor: COLORS.bgSurface }}
          >
            {copiedCmd ? 'コピー済み' : 'コマンドをコピー'}
          </Button>
        </Paper>
      </Stack>
    </Container>
  );
}