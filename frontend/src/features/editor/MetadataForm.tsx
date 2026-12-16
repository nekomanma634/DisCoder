import {
  Box,
  Checkbox,
  FormControlLabel,
  MenuItem,
  Paper,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import { COLORS } from '../../constants/tokens';
import type {
  ContestTypeOption,
  EditorDraft,
  EditorMode,
  HeuristicScoreMode,
} from './types';

interface MetadataFormProps {
  draft: EditorDraft;
  onModeChange: (nextMode: EditorMode) => void;
  onChange: <K extends keyof EditorDraft>(key: K, value: EditorDraft[K]) => void;
}

export default function MetadataForm({ draft, onModeChange, onChange }: MetadataFormProps) {
  const isContest = draft.mode === 'contest';
  const isHeuristic = draft.mode === 'problem_heuristic';

  return (
    <Paper
      variant="outlined"
      sx={{
        p: 2,
        bgcolor: COLORS.bgSurface,
        borderColor: COLORS.border,
      }}
    >
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 1.5,
          mb: 2,
        }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: COLORS.textPrimary }}>
          作成モード・メタデータ設定
        </Typography>

        <ToggleButtonGroup
          size="small"
          exclusive
          value={draft.mode}
          onChange={(_, val: EditorMode | null) => {
            if (val) onModeChange(val);
          }}
        >
          <ToggleButton value="problem_algo" sx={{ textTransform: 'none', px: 1.5 }}>
            問題（アルゴリズム）
          </ToggleButton>
          <ToggleButton value="problem_heuristic" sx={{ textTransform: 'none', px: 1.5 }}>
            問題（ヒューリスティック）
          </ToggleButton>
          <ToggleButton value="contest" sx={{ textTransform: 'none', px: 1.5 }}>
            コンテスト概要
          </ToggleButton>
        </ToggleButtonGroup>
      </Box>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
          gap: 1.5,
        }}
      >
        <TextField
          size="small"
          label={isContest ? 'コンテスト ID' : '問題 ID'}
          value={draft.id}
          onChange={(e) => onChange('id', e.target.value)}
          placeholder={isContest ? 'dbc001' : isHeuristic ? 'dhc001_a' : 'dbc001_a'}
          helperText={isContest ? '半角英数字・_・-' : '半角英数字・_ のみ'}
        />

        <TextField
          size="small"
          label={isContest ? 'コンテストタイトル' : '問題タイトル'}
          value={draft.title}
          onChange={(e) => onChange('title', e.target.value)}
          placeholder={isContest ? 'Discoder Beginner Contest 001' : 'はじめての足し算'}
          sx={{ gridColumn: { xs: 'span 1', md: 'span 2' } }}
        />

        {isContest ? (
          <TextField
            select
            size="small"
            label="コンテスト種別"
            value={draft.contestType}
            onChange={(e) => onChange('contestType', e.target.value as ContestTypeOption)}
          >
            <MenuItem value="algorithm">アルゴリズム (通常)</MenuItem>
            <MenuItem value="heuristic">ヒューリスティック (AHC形式)</MenuItem>
          </TextField>
        ) : (
          <TextField
            size="small"
            label="所属コンテスト ID（任意）"
            value={draft.contestId}
            onChange={(e) => onChange('contestId', e.target.value)}
            placeholder="dbc001"
            helperText="/import_md 利用時に指定"
          />
        )}

        {isContest ? (
          <>
            <TextField
              size="small"
              type="datetime-local"
              label="開始日時 (JST)"
              value={draft.startTimeLocal}
              onChange={(e) => onChange('startTimeLocal', e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ gridColumn: { xs: 'span 1', md: 'span 2' } }}
            />
            <TextField
              size="small"
              type="datetime-local"
              label="終了日時 (JST)"
              value={draft.endTimeLocal}
              onChange={(e) => onChange('endTimeLocal', e.target.value)}
              slotProps={{ inputLabel: { shrink: true } }}
              sx={{ gridColumn: { xs: 'span 1', md: 'span 2' } }}
            />
          </>
        ) : (
          <>
            {!isHeuristic && (
              <TextField
                size="small"
                type="number"
                label="配点"
                value={draft.score}
                onChange={(e) => onChange('score', Number(e.target.value))}
                slotProps={{ htmlInput: { min: 1, step: 100 } }}
              />
            )}

            <TextField
              size="small"
              type="number"
              label="実行時間制限 (秒)"
              value={draft.timeLimit}
              onChange={(e) => onChange('timeLimit', Number(e.target.value))}
              slotProps={{ htmlInput: { min: 0.1, step: 0.5 } }}
            />

            <TextField
              size="small"
              type="number"
              label="メモリ制限 (MB)"
              value={draft.memoryLimit}
              onChange={(e) => onChange('memoryLimit', Number(e.target.value))}
              slotProps={{ htmlInput: { min: 16, step: 128 } }}
            />

            {isHeuristic && (
              <>
                <TextField
                  select
                  size="small"
                  label="スコア集計方式"
                  value={draft.scoreMode}
                  onChange={(e) => onChange('scoreMode', e.target.value as HeuristicScoreMode)}
                >
                  <MenuItem value="absolute_max">絶対スコア（最大・合算）</MenuItem>
                  <MenuItem value="relative_max">相対スコア（大きいほど高得点）</MenuItem>
                  <MenuItem value="relative_min">相対スコア（小さいほど高得点）</MenuItem>
                </TextField>

                <TextField
                  size="small"
                  type="number"
                  label="相対スケール基準"
                  value={draft.relativeScale}
                  onChange={(e) => onChange('relativeScale', Number(e.target.value))}
                  slotProps={{ htmlInput: { min: 1, step: 1000000 } }}
                />

                <FormControlLabel
                  control={
                    <Checkbox
                      size="small"
                      checked={draft.partialScoring}
                      onChange={(e) => onChange('partialScoring', e.target.checked)}
                    />
                  }
                  label={
                    <Typography variant="body2" sx={{ color: COLORS.textSecondary }}>
                      部分点を有効にする (partial_scoring)
                    </Typography>
                  }
                  sx={{ gridColumn: { xs: 'span 1', sm: 'span 2' } }}
                />
              </>
            )}
          </>
        )}
      </Box>
    </Paper>
  );
}