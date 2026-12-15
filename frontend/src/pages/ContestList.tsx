import { useMemo, useState } from 'react';
import { Box, Container, Typography } from '@mui/material';
import { discoderApi } from '../api/discoderApi';
import LoadingSpinner from '../components/LoadingSpinner';
import SearchField from '../components/SearchField';
import ContestTableSection from '../features/contests/ContestTableSection';
import { groupAndSortContests } from '../features/contests/logic';
import { useAsyncData } from '../hooks/useAsyncData';
import type { ContestSummary } from '../types/discoder';

const EMPTY_CONTESTS: ContestSummary[] = [];

export default function ContestList() {
  const [query, setQuery] = useState('');

  const { data: contests, loading } = useAsyncData(
    (signal) => discoderApi.getContestsIndex({ signal }),
    [],
    { initialData: EMPTY_CONTESTS }
  );

  const { active, upcoming, ended } = useMemo(
    () => groupAndSortContests(contests, query),
    [contests, query]
  );

  if (loading) {
    return <LoadingSpinner mt={10} />;
  }

  return (
    <Container maxWidth="lg">
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 2,
          mb: 3,
        }}
      >
        <Typography variant="h4" sx={{ fontWeight: 'bold' }}>
          コンテスト一覧
        </Typography>

        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="コンテスト名 / ID で検索"
          sx={{ minWidth: 260, bgcolor: 'background.paper' }}
        />
      </Box>

      {active.length > 0 && (
        <ContestTableSection
          title="🔴 開催中のコンテスト"
          accentColor="#E74C3C"
          chipLabel="開催中"
          chipColor="error"
          contests={active}
          emptyMessage="現在開催中のコンテストはありません。"
        />
      )}

      <ContestTableSection
        title="予定されているコンテスト"
        accentColor="#3498DB"
        chipLabel="開催予定"
        chipColor="info"
        contests={upcoming}
        emptyMessage="予定されているコンテストはありません。"
      />

      <ContestTableSection
        title="終了したコンテスト"
        accentColor="#95A5A6"
        chipLabel="終了"
        chipColor="default"
        contests={ended}
        emptyMessage="終了したコンテストはまだありません。"
      />
    </Container>
  );
}