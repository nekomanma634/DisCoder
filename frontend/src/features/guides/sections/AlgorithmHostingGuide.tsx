import { Box, Typography } from '@mui/material';
import { COLORS } from '../../../constants/tokens';
import { CodeSpecBox, InlineCode, StepList } from '../../../components/GuidePrimitives';

export default function AlgorithmHostingGuide() {
  return (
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
          <li>
            作成したコンテストや問題を削除したい場合は、Admin 権限で <InlineCode>/delete_contest</InlineCode> または <InlineCode>/delete_problem</InlineCode>（<InlineCode>contest</InlineCode> 指定でコンテスト内からのみ除外）を実行してください。
          </li>
        </Box>
      </Box>
    </>
  );
}