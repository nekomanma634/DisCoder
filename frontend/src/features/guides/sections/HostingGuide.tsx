import { Box, Tab, Tabs, Typography } from '@mui/material';
import { COLORS } from '../../../constants/tokens';
import { CodeSpecBox, InlineCode, StepList } from '../../../components/GuidePrimitives';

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

      {hostingTab === 'algorithm' ? (
        <>
          <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.75 }}>
            Admin / Staff が通常コンテストを企画してから終了・レート確定させるまでの標準手順です。操作はすべて Discord のスラッシュコマンドで行います。
          </Typography>

          <StepList
            items={[
              {
                step: '1',
                title: '事前準備（権限・ジャッジ環境の確認）',
                body: (
                  <>
                    運営メンバーへ必要に応じて <InlineCode>/set_role</InlineCode>（Admin 専用）で <InlineCode>staff</InlineCode> 権限を付与します。続けて <InlineCode>/sandbox action:status</InlineCode> でジャッジ用コンテナが稼働中か確認し、停止していれば <InlineCode>/sandbox action:start</InlineCode> で起動しておきます。
                  </>
                ),
              },
              {
                step: '2',
                title: '問題の作成とテストケース検証',
                body: (
                  <>
                    <InlineCode>/create_problem</InlineCode> に問題ID・タイトル・問題文（<InlineCode>.md</InlineCode>）・テストケース（<InlineCode>.zip</InlineCode>）・任意で設定ファイル（<InlineCode>config.json</InlineCode>）を添付して登録します。登録後、開始前に Admin が <InlineCode>/test_problem</InlineCode> で想定解を実行し、AC 判定や実行時間・メモリ制限に問題がないか必ず検証してください（検証提出は順位・レートに影響しません）。
                  </>
                ),
              },
              {
                step: '3',
                title: 'コンテストの構築と問題の紐づけ',
                body: (
                  <>
                    コンテストのメタデータ（ID・タイトル・開始／終了時刻など）を記載した Markdown を <InlineCode>/import_md</InlineCode> で取り込み、コンテストを作成します。既存の問題を割り当てる場合は <InlineCode>/list_problems</InlineCode> で問題IDを確認のうえ <InlineCode>/add_problem</InlineCode> で追加します。
                  </>
                ),
              },
              {
                step: '4',
                title: 'Web 公開と参加者へのアナウンス',
                body: (
                  <>
                    <InlineCode>/publish_contest contest:&lt;ID&gt;</InlineCode> を実行すると、問題データと初期順位表が <InlineCode>frontend/public/contests/</InlineCode> へ出力されます。フロントエンドへ反映・公開したうえで、参加者に <InlineCode>/register</InlineCode> と <InlineCode>/join_contest contest:&lt;ID&gt;</InlineCode> の実行を案内してください（開始前の <InlineCode>/submit</InlineCode> は自動でブロックされます）。
                  </>
                ),
              },
              {
                step: '5',
                title: '開催中の運用と終了後のレート確定',
                body: (
                  <>
                    開催中はスケジューラが自動で順位表 JSON を定期更新します。終了時刻を過ぎると、スケジューラが未計算のコンテストを検知して<strong>時間内（本番）の成績のみ</strong>でレーティングを1回だけ確定し、ユーザー情報を Web 出力します。終了後の <InlineCode>/submit</InlineCode> は自動で Upsolve 提出扱いとなり、本番順位・ユーザーレーティングには影響しません。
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
              title="testcases.zip のフォルダ構成"
              code={`testcases.zip
├── in/
│   ├── sample1.in
│   └── case1.in
└── out/
    ├── sample1.out
    └── case1.out`}
            />
            <CodeSpecBox
              title="config.json の記述例（省略可）"
              code={`{
  "score": 200,
  "time_limit": 2.0,
  "memory_limit": 256
}`}
            />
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
              運用上の注意・配点目安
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
                少人数回は配点から推定する事前難易度の影響が大きくなるため、配点は原則 <InlineCode>100(灰)</InlineCode> / <InlineCode>200(茶)</InlineCode> / <InlineCode>300(緑)</InlineCode> / <InlineCode>400(水)</InlineCode> / <InlineCode>500(青)</InlineCode> を目安に統一してください。
              </li>
              <li>
                問題文や配点を修正した際は <InlineCode>/publish_contest</InlineCode> を再実行すると Web 側へ即時反映されます。
              </li>
              <li>
                レート計算式の変更などで過去の全終了コンテストをやり直す場合のみ <InlineCode>/recalc_ratings</InlineCode> を実行してください（通常開催時は自動確定されるため不要です）。
              </li>
            </Box>
          </Box>
        </>
      ) : (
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
            </Box>
          </Box>
        </>
      )}
    </Box>
  );
}