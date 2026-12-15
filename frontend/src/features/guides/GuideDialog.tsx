import { useState } from 'react';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import { ACTION_BUTTON_SX, COLORS, FLAT_DIALOG_SLOT_PROPS } from '../../constants/tokens';
import type { LanguageEntry } from '../../types/discoder';
import { GUIDE_TITLES, type GuideKey } from './data/guideData';
import { HowtoGuide, LanguagesGuide, RulesGuide } from './sections/BasicGuides';
import CommandsGuide from './sections/CommandsGuide';
import HostingGuide from './sections/HostingGuide';
import RatingGuide from './sections/RatingGuide';

interface GuideDialogProps {
  openGuide: GuideKey;
  onClose: () => void;
  languages: LanguageEntry[];
  copiedCmd: string | null;
  onCopy: (cmd: string) => void;
}

export default function GuideDialog({
  openGuide,
  onClose,
  languages,
  copiedCmd,
  onCopy,
}: GuideDialogProps) {
  const [cmdTab, setCmdTab] = useState<'user' | 'admin'>('user');
  const [hostingTab, setHostingTab] = useState<'algorithm' | 'heuristic'>('algorithm');

  const isWideGuide =
    openGuide === 'rating' ||
    openGuide === 'languages' ||
    openGuide === 'commands' ||
    openGuide === 'hosting';

  return (
    <Dialog
      open={openGuide !== null}
      onClose={onClose}
      maxWidth={isWideGuide ? 'md' : 'sm'}
      fullWidth
      slotProps={FLAT_DIALOG_SLOT_PROPS}
    >
      <DialogTitle
        sx={{
          px: 2.5,
          py: 1.5,
          bgcolor: COLORS.bgSubtle,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 700, color: COLORS.textPrimary }}>
          {openGuide ? GUIDE_TITLES[openGuide] : ''}
        </Typography>
        <IconButton size="small" onClick={onClose} aria-label="閉じる">
          <CloseIcon sx={{ fontSize: 18, color: COLORS.textSecondary }} />
        </IconButton>
      </DialogTitle>

      <DialogContent dividers sx={{ px: 2.5, py: 2.5, borderColor: COLORS.border }}>
        {openGuide === 'hosting' && (
          <HostingGuide hostingTab={hostingTab} onTabChange={setHostingTab} />
        )}
        {openGuide === 'howto' && <HowtoGuide />}
        {openGuide === 'commands' && (
          <CommandsGuide
            cmdTab={cmdTab}
            onTabChange={setCmdTab}
            copiedCmd={copiedCmd}
            onCopy={onCopy}
          />
        )}
        {openGuide === 'rating' && <RatingGuide />}
        {openGuide === 'rules' && <RulesGuide />}
        {openGuide === 'languages' && <LanguagesGuide languages={languages} />}
      </DialogContent>

      <DialogActions sx={{ px: 2.5, py: 1.25, bgcolor: COLORS.bgSubtle }}>
        <Button onClick={onClose} size="small" variant="outlined" sx={ACTION_BUTTON_SX}>
          閉じる
        </Button>
      </DialogActions>
    </Dialog>
  );
}