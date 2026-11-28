import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { Container, Card, CardContent, Box, Tabs, Tab, CircularProgress, Button } from '@mui/material';
import MarkdownRenderer from '../components/MarkdownRenderer';

export default function ProblemDetail() {
  const { contestId, taskId } = useParams();
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [tabIndex, setTabIndex] = useState(0);

  useEffect(() => {
    // Goがpublic配下に出力した問題のmdファイルをフェッチ
    fetch(`/exports/problems/${taskId}.md`)
      .then((res) => {
        if (!res.ok) throw new Error('問題が見つかりません');
        return res.text();
      })
      .then((text) => {
        setContent(text);
        setLoading(false);
      })
      .catch(() => {
        setContent('### 404\n問題のMarkdownファイルが見つかりません。');
        setLoading(false);
      });
  }, [taskId]);

  if (loading) return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;

  return (
    <Container maxWidth="lg">
      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={tabIndex} onChange={(e, val) => setTabIndex(val)} textColor="primary">
          <Tab label="問題文" />
          <Tab label="提出" />
        </Tabs>
      </Box>

      {tabIndex === 0 && (
        <Card elevation={2}>
          <CardContent sx={{ p: 4 }}>
            {/* 前回の回答で作成したMarkdownRendererを使用 */}
            <MarkdownRenderer content={content} />
            <Box sx={{ mt: 4, display: 'flex', justifyContent: 'center' }}>
              <Button variant="contained" color="secondary" size="large" onClick={() => setTabIndex(1)}>
                提出画面へ
              </Button>
            </Box>
          </CardContent>
        </Card>
      )}

      {tabIndex === 1 && (
        <Card elevation={2}>
          <CardContent sx={{ p: 4 }}>
            Discord Bot経由、またはここに直接提出フォームを実装
          </CardContent>
        </Card>
      )}
    </Container>
  );
}