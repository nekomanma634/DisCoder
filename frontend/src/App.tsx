import { lazy, Suspense } from 'react';
import { HashRouter, Route, Routes, useLocation } from 'react-router-dom';
import { Box, CssBaseline, ThemeProvider } from '@mui/material';
import ErrorBoundary from './components/ErrorBoundary';
import LoadingSpinner from './components/LoadingSpinner';
import Navbar from './components/Navbar';
import { ROUTES } from './constants/routes';
import { discoderTheme } from './them/theme';

const Home            = lazy(() => import('./pages/Home'));
const ContestList     = lazy(() => import('./pages/ContestList'));
const ContestDetail   = lazy(() => import('./pages/ContestDetail'));
const ContestRanking  = lazy(() => import('./pages/ContestRanking'));
const ProblemDetail   = lazy(() => import('./pages/ProblemDetail'));
const UserRanking     = lazy(() => import('./pages/UserRanking'));
const UserProfile     = lazy(() => import('./pages/UserProfile'));
const MarkdownEditor  = lazy(() => import('./pages/MarkdownEditor'));

function AppRoutes() {
  const location = useLocation();

  return (
    <ErrorBoundary
      key={location.pathname}
      fallbackTitle="ページの表示中にエラーが発生しました"
    >
      <Suspense fallback={<LoadingSpinner size={28} mt={10} />}>
        <Routes>
          <Route path={ROUTES.home} element={<Home />} />
          {/* 全ユーザーを含めたランキング */}
          <Route path={ROUTES.ranking} element={<UserRanking />} />
          {/* ユーザ情報のページ */}
          <Route path="/users/:discordId" element={<UserProfile />} />
          {/* コンテストごとのランキングページ */}
          <Route path="/contests/:contestId/ranking" element={<ContestRanking />} />
          {/* コンテスト一覧ページ */}
          <Route path={ROUTES.contests} element={<ContestList />} />
          {/* コンテストページ */}
          <Route path="/contests/:contestId" element={<ContestDetail />} />
          {/* 問題ページ */}
          <Route path="/contests/:contestId/tasks/:taskId" element={<ProblemDetail />} />
          {/* Markdown エディター */}
          <Route path={ROUTES.editor} element={<MarkdownEditor />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <ThemeProvider theme={discoderTheme}>
      <CssBaseline />
      <ErrorBoundary>
        <HashRouter>
          <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
            <Navbar />
            <Box component="main" sx={{ flexGrow: 1, py: 4 }}>
              <AppRoutes />
            </Box>
          </Box>
        </HashRouter>
      </ErrorBoundary>
    </ThemeProvider>
  );
}