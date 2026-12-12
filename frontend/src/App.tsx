import { HashRouter, Routes, Route } from 'react-router-dom';
import { ThemeProvider, createTheme, CssBaseline, Box } from '@mui/material';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import ContestDetail from './pages/ContestDetail';
import ProblemDetail from './pages/ProblemDetail';
import ContestList from './pages/ContestList';
import ContestRanking from './pages/ContestRanking';
import UserRanking from './pages/UserRanking';
import UserProfile from './pages/UserProfile';

const theme = createTheme({
  palette: {
    mode: 'light',
    primary: { main: '#2C3E50' },
    secondary: { main: '#3498DB' },
    background: { default: '#F5F7FA' }
  },
  typography: {
    fontFamily: '"Helvetica Neue", Arial, "Hiragino Kaku Gothic ProN", "Hiragino Sans", Meiryo, sans-serif',
  },
});

function App() {
  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <HashRouter>
        <Box sx={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
          <Navbar />
          <Box component="main" sx={{ flexGrow: 1, py: 4 }}>
            <Routes>
              <Route path="/" element={<Home />} />
              
              {/* 全ユーザーを含めたランキング */}
              <Route path="/ranking" element={<UserRanking />} />
              {/* ユーザ情報のページ */}
              <Route path="/users/:discordId" element={<UserProfile />} />
              {/* コンテストごとのランキングページ*/}
              <Route path="/contests/:contestId/ranking" element={<ContestRanking />} />
              {/* コンテスト一覧ページ */}
              <Route path="/contests" element={<ContestList />} />
              {/* コンテストページ */}
              <Route path="/contests/:contestId" element={<ContestDetail />} />
              {/* 問題ページ */}
              <Route path="/contests/:contestId/tasks/:taskId" element={<ProblemDetail />} />
            </Routes>
          </Box>
        </Box>
      </HashRouter>
    </ThemeProvider>
  );
}

export default App;