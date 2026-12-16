import { Box, Typography } from '@mui/material';
import { COLORS } from '../../../constants/tokens';
import { CodeSpecBox, InlineCode, StepList } from '../../../components/GuidePrimitives';

export default function HeuristicHostingGuide() {
  return (
    <>
      <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.75 }}>
        最適化問題（AHC 形式）のコンテストを開催する手順です。正解出力ファイル（<InlineCode>.out</InlineCode>）の代わりに、入力と解答出力を受け取って採点する <strong>Scorer プログラム</strong> を添付して問題を作成します。
      </Typography>

      <StepList
        items={[
          {
            step: '1',
            title: '事前準備（ジャッジ環境・Scorer 言語の確認）',
            body: (
              <>
                <InlineCode>/sandbox action:status</InlineCode> でジャッジ用コンテナが稼働中か確認します。Scorer には <InlineCode>languages.json</InlineCode> に登録されている任意の言語（<InlineCode>.py</InlineCode> / <InlineCode>.cpp</InlineCode> / <InlineCode>.rs</InlineCode> / <InlineCode>.go</InlineCode> 等）を使用できます。
              </>
            ),
          },
          {
            step: '2',
            title: 'ヒューリスティック問題の作成と Scorer 検証',
            body: (
              <>
                <InlineCode>/create_heuristic_problem</InlineCode> に問題ID・タイトル・問題文（<InlineCode>.md</InlineCode>）・入力のみの <InlineCode>testcases.zip</InlineCode>・採点プログラム（<InlineCode>scorer</InlineCode>）・集計方式（<InlineCode>score_mode</InlineCode>）・任意で <InlineCode>config.json</InlineCode> を添付して登録します。登録後、Admin が <InlineCode>/test_problem</InlineCode> でサンプル解を実行し、採点結果や制約違反時の <InlineCode>WA</InlineCode> 判定を検証してください。
              </>
            ),
          },
          {
            step: '3',
            title: 'ヒューリスティックコンテストの作成と問題追加',
            body: (
              <>
                <InlineCode>/import_md</InlineCode> でコンテスト定義 Markdown をアップロードする際、オプションの <InlineCode>type</InlineCode> で <strong>ヒューリスティック (AHC形式)</strong> を選択します（フロントマターに <InlineCode>contest_type: heuristic</InlineCode> と記述しても自動認識されます）。続けて <InlineCode>/add_problem</InlineCode> で問題を紐づけます。
              </>
            ),
          },
          {
            step: '4',
            title: 'Web 公開と参加者へのアナウンス',
            body: (
              <>
                <InlineCode>/publish_contest contest:&lt;ID&gt;</InlineCode> で問題と初期順位表を出力します。相対スコア方式（<InlineCode>relative_max</InlineCode> / <InlineCode>relative_min</InlineCode>）の場合、順位表には 1 ケースあたり <InlineCode>10^9</InlineCode> 点基準の換算得点と、元の評価値（生スコア）の両方が表示されます。
              </>
            ),
          },
          {
            step: '5',
            title: '開催中のスコア集計と終了後のレート確定',
            body: (
              <>
                開催中は提出ごとに全ケースが採点され、相対スコアがリアルタイムに再計算されます。終了時刻を過ぎると、本番提出の順位に基づく相対パフォーマンスでレーティングが1回だけ確定し、終了後の提出は Upsolve 扱いとなります。
              </>
            ),
          },
        ]}
      />

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' },
          gap: 1.5,
        }}
      >
        <CodeSpecBox
          title="testcases.zip の構成（入力ファイルのみ）"
          code={`testcases.zip
├── case1.in   (または .txt)
├── case2.in
└── case3.in
# out/ フォルダは不要です`}
        />
        <CodeSpecBox
          title="config.json の記述例（省略可）"
          code={`{
  "time_limit": 2.0,
  "memory_limit": 512,
  "relative_scale": 1000000000,
  "partial_scoring": false
}`}
        />
      </Box>

      <Box
        sx={{
          p: 1.5,
          borderRadius: 1,
          bgcolor: COLORS.bgSubtle,
          border: `1px solid ${COLORS.border}`,
        }}
      >
        <Typography variant="caption" sx={{ fontWeight: 700, color: COLORS.textPrimary, display: 'block', mb: 0.6 }}>
          Scorer プログラムの入出力仕様
        </Typography>
        <Typography variant="caption" sx={{ color: COLORS.textSecondary, display: 'block', mb: 0.75, lineHeight: 1.6 }}>
          ジャッジは <InlineCode>scorer &lt;入力ファイルパス&gt; &lt;解答出力ファイルパス&gt;</InlineCode> の引数で実行します。制約違反時は終了コード <InlineCode>1</InlineCode>（非0）で終了すると <InlineCode>WA</InlineCode> 扱いとなり、標準エラー出力の先頭が理由として表示されます。
        </Typography>
        <Box
          component="pre"
          sx={{
            m: 0,
            fontFamily: 'monospace',
            fontSize: '0.75rem',
            lineHeight: 1.6,
            color: COLORS.textPrimary,
            overflowX: 'auto',
          }}
        >
{`# 正常時の標準出力（以下のいずれかの形式に対応）
123456
Score = 123456
{"score": 123456, "valid": true, "message": "turns=42"}`}
        </Box>
      </Box>

      <Box
        sx={{
          px: 1.75,
          py: 1.25,
          borderRadius: 1,
          border: `1px solid ${COLORS.border}`,
          bgcolor: COLORS.bgSurface,
        }}
      >
        <Typography variant="caption" sx={{ fontWeight: 700, color: COLORS.textPrimary, display: 'block', mb: 0.5 }}>
          運用上の注意（ヒューリスティック回）
        </Typography>
        <Box
          component="ul"
          sx={{
            m: 0,
            pl: 2.25,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.4,
            color: COLORS.textSecondary,
            fontSize: '0.8rem',
            lineHeight: 1.65,
          }}
        >
          <li>
            <InlineCode>relative_max</InlineCode> / <InlineCode>relative_min</InlineCode> では<strong>最新の有効提出</strong>が採用されます（<InlineCode>absolute_max</InlineCode> は最高得点の提出を採用）。
          </li>
          <li>
            デフォルト（<InlineCode>partial_scoring: false</InlineCode>）では全テストケースを通過した提出のみ有効となります。一部ケースが失敗しても他ケースを合算したい場合は <InlineCode>true</InlineCode> に設定してください。
          </li>
          <li>
            問題文や Scorer を修正した際は <InlineCode>/publish_contest</InlineCode> を再実行すると Web 側へ反映されます。
          </li>
          <li>
            作成したコンテストや問題を削除したい場合は、Admin 権限で <InlineCode>/delete_contest</InlineCode> または <InlineCode>/delete_problem</InlineCode>（<InlineCode>contest</InlineCode> 指定でコンテスト内からのみ除外）を実行してください。
          </li>
        </Box>
      </Box>
    </>
  );
}