import { Box, Tab, Tabs } from '@mui/material';
import { COLORS } from '../../../constants/tokens';
import AlgorithmHostingGuide from './AlgorithmHostingGuide';
import HeuristicHostingGuide from './HeuristicHostingGuide';

interface HostingGuideProps {
  hostingTab: 'algorithm' | 'heuristic';
  onTabChange: (tab: 'algorithm' | 'heuristic') => void;
}

export default function HostingGuide({ hostingTab, onTabChange }: HostingGuideProps) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
      <Box sx={{ borderBottom: `1px solid ${COLORS.border}` }}>
        <Tabs
          value={hostingTab}
          onChange={(_, v: 'algorithm' | 'heuristic') => onTabChange(v)}
          sx={{ minHeight: 38, '& .MuiTab-root': { minHeight: 38, py: 0.75, fontSize: '0.84rem', fontWeight: 600 } }}
        >
          <Tab value="algorithm" label="アルゴリズム (通常形式)" />
          <Tab value="heuristic" label="ヒューリスティック (AHC形式)" />
        </Tabs>
      </Box>

      {hostingTab === 'algorithm' ? <AlgorithmHostingGuide /> : <HeuristicHostingGuide />}
    </Box>
  );
}