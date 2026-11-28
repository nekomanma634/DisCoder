import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Container, Card, CardContent, Typography, Box, CircularProgress, Button } from '@mui/material';
import MarkdownRenderer from '../components/MarkdownRenderer';

export default function ContestDetail() {
  const { contestId } = useParams();
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Goがpublic配下に出力したmdファイルをフェッチ
    fetch(`/exports/contests/${contestId}.md`)
      .then((res) => {
        if (!res.ok) throw new Error('コンテストが見つかりません');
        return res.text();
      })
      .then((text) => {
        setContent(text);
        setLoading(false);
      })
      .catch(() => {
        setContent('### 404\nお探しのコンテストMarkdownファイルが見つかりません。Goのexportコマンドが正しく実行されているか確認してください。');
        setLoading(false);
      });
  }, [contestId]);

  if (loading) return <Box sx={{ display: 'flex', justifyContent: 'center', mt: 10 }}><CircularProgress /></Box>;

  return (
    <Container maxWidth="lg">
      <Card elevation={2}>
        <CardContent sx={{ p: 4 }}>
          {/* コンテスト概要のマークダウンを描画 */}
          <MarkdownRenderer content={content} />
          
          <Box sx={{ mt: 4, display: 'flex', gap: 2 }}>
            <Button component={Link} to={`/contests/${contestId}/tasks/${contestId}-a`} variant="contained" color="secondary">
              A問題へ進む
            </Button>
            {/* ※実際はGoから問題リスト(JSON等)もexportしておき、ここでリスト表示するのがベストです */}
          </Box>
        </CardContent>
      </Card>
    </Container>
  );
}