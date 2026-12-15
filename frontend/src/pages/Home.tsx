import { lazy, Suspense, useMemo, useState } from 'react';
import { Box, Container } from '@mui/material';
import { discoderApi, type HomeDataBundle } from '../api/discoderApi';
import { splitHomeContests } from '../features/contests/logic';
import type { GuideKey } from '../features/guides/data/guideData';
import AnnouncementsPanel from '../features/home/AnnouncementsPanel';
import { ActiveContestsPanel, EndedContestsPanel } from '../features/home/ContestPanels';
import {
  DocumentsPanel,
  LanguagesPanel,
  QuickCommandsPanel,
} from '../features/home/SidebarWidgets';
import TopRankingPanel from '../features/home/TopRankingPanel';
import { getTopUsers } from '../features/users/logic';
import { useAsyncData } from '../hooks/useAsyncData';
import { useClipboard } from '../hooks/useClipboard';
import type { AnnouncementItem } from '../types/discoder';

// MarkdownRenderer / KaTeX を含むモーダルは初回オープン時まで遅延ロード
const AnnouncementDialog = lazy(
  () => import('../features/announcements/AnnouncementDialog')
);
const GuideDialog = lazy(() => import('../features/guides/GuideDialog'));

const EMPTY_HOME_BUNDLE: HomeDataBundle = {
  contests: [],
  users: [],
  announcements: [],
  languages: [],
};

export default function Home() {
  const [openGuide, setOpenGuide] = useState<GuideKey>(null);
  const [hasOpenedGuide, setHasOpenedGuide] = useState(false);
  const [selectedAnnouncement, setSelectedAnnouncement] = useState<AnnouncementItem | null>(null);
  const [hasOpenedAnnouncement, setHasOpenedAnnouncement] = useState(false);

  const { copiedValue: copiedCmd, copy: handleCopy } = useClipboard();

  const { data, loading } = useAsyncData(
    (signal) => discoderApi.getHomeBundle(signal),
    [],
    { initialData: EMPTY_HOME_BUNDLE }
  );

  const { contests, users, announcements, languages } = data;
  const { activeOrUpcoming, recentEnded } = useMemo(
    () => splitHomeContests(contests),
    [contests]
  );
  const topUsers = useMemo(() => getTopUsers(users, 10), [users]);

  const handleOpenGuide = (key: Exclude<GuideKey, null>) => {
    setHasOpenedGuide(true);
    setOpenGuide(key);
  };

  const handleSelectAnnouncement = (item: AnnouncementItem) => {
    setHasOpenedAnnouncement(true);
    setSelectedAnnouncement(item);
  };

  return (
    <Container maxWidth="lg" sx={{ py: 1 }}>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 2.2fr) minmax(0, 1fr)' },
          gap: 3,
          alignItems: 'start',
        }}
      >
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <ActiveContestsPanel contests={activeOrUpcoming} loading={loading} />
          <EndedContestsPanel contests={recentEnded} loading={loading} />
          <AnnouncementsPanel
            announcements={announcements}
            loading={loading}
            onSelect={handleSelectAnnouncement}
          />
        </Box>

        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <TopRankingPanel users={topUsers} loading={loading} />
          <LanguagesPanel
            languages={languages}
            loading={loading}
            onOpenLanguages={() => handleOpenGuide('languages')}
          />
          <QuickCommandsPanel copiedCmd={copiedCmd} onCopy={handleCopy} />
          <DocumentsPanel onOpenGuide={handleOpenGuide} />
        </Box>
      </Box>

      {hasOpenedAnnouncement && (
        <Suspense fallback={null}>
          <AnnouncementDialog
            announcement={selectedAnnouncement}
            onClose={() => setSelectedAnnouncement(null)}
          />
        </Suspense>
      )}

      {hasOpenedGuide && (
        <Suspense fallback={null}>
          <GuideDialog
            openGuide={openGuide}
            onClose={() => setOpenGuide(null)}
            languages={languages}
            copiedCmd={copiedCmd}
            onCopy={handleCopy}
          />
        </Suspense>
      )}
    </Container>
  );
}