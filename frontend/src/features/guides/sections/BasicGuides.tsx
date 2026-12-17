import {
  Box,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { COLORS } from '../../../constants/tokens';
import type { LanguageEntry } from '../../../types/discoder';
import { InlineCode, StepList } from '../../../components/GuidePrimitives';
import { JUDGE_STATUSES } from '../data/guideData';

export function HowtoGuide() {
  return (
    <StepList
      items={[
        {
          step: '1',
          title: 'アカウント登録',
          body: (
            <>
              Discord サーバー上で <InlineCode>/register handle:&lt;希望名&gt;</InlineCode> を実行します。初回のみ必要です。
              <Typography variant="body2" sx={{ color: COLORS.textSecondary, mt: 0.75 }}>
              Web サイト上ではここで登録したハンドルネームとランダムな公開 ID のみが表示され、Discord のユーザー名や ID、CDN URL は公開されません。登録後も <InlineCode>/change_handle</InlineCode> でハンドルネームの変更、<InlineCode>/toggle_avatar</InlineCode> でアイコン表示の ON/OFF が可能です。
            </Typography>
            </>
          ),
        },
        {
          step: '2',
          title: 'コンテストへエントリー',
          body: (
            <>
              参加するコンテスト ID を指定して <InlineCode>/join_contest</InlineCode> を実行します。開始前でも登録できます。
            </>
          ),
        },
        {
          step: '3',
          title: '問題を確認して提出',
          body: (
            <>
              この Web サイトで問題文を確認し、Discord の <InlineCode>/submit</InlineCode> にソースコードを添付して提出します。ジャッジ結果は Bot から DM で届きます。
            </>
          ),
        },
      ]}
    />
  );
}

export function RulesGuide() {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.25 }}>
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 0.75 }}>
          得点・順位の決まり方
        </Typography>
        <Box
          component="ul"
          sx={{
            m: 0,
            pl: 2.25,
            display: 'flex',
            flexDirection: 'column',
            gap: 0.6,
            color: COLORS.textSecondary,
            fontSize: '0.875rem',
            lineHeight: 1.7,
          }}
        >
          <li>各問題で初めて AC したときに配点が加算されます（2回目以降の AC による加点はありません）。</li>
          <li>同点の場合は、最後に初 AC を獲得した時刻が早い参加者が上位になります。</li>
          <li>コンテスト開催期間外の提出は原則受け付けられません。</li>
        </Box>
      </Box>

      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 1 }}>
          ジャッジ判定
        </Typography>
        <TableContainer sx={{ border: `1px solid ${COLORS.border}`, borderRadius: 1 }}>
          <Table size="small">
            <TableBody>
              {JUDGE_STATUSES.map((st) => (
                <TableRow key={st.code} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                  <TableCell sx={{ width: 68, py: 0.85, pl: 1.5, pr: 1 }}>
                    <Box
                      component="span"
                      sx={{
                        display: 'inline-block',
                        minWidth: 40,
                        textAlign: 'center',
                        px: 0.75,
                        py: 0.15,
                        borderRadius: 0.75,
                        bgcolor: st.bg,
                        color: st.color,
                        fontFamily: 'monospace',
                        fontSize: '0.76rem',
                        fontWeight: 700,
                      }}
                    >
                      {st.code}
                    </Box>
                  </TableCell>
                  <TableCell sx={{ py: 0.85, color: COLORS.textSecondary, fontSize: '0.84rem' }}>
                    {st.desc}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    </Box>
  );
}

export function LanguagesGuide({ languages }: { languages: LanguageEntry[] }) {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
      <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.7 }}>
        添付されたファイルの拡張子から言語を自動判別します。PyPy を使う場合は拡張子を <InlineCode>.pypy</InlineCode> にして提出してください。
      </Typography>

      <TableContainer sx={{ border: `1px solid ${COLORS.border}`, borderRadius: 1 }}>
        <Table size="small">
          <TableHead sx={{ bgcolor: COLORS.bgSubtle }}>
            <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.76rem', py: 0.85 } }}>
              <TableCell sx={{ width: 96 }}>言語</TableCell>
              <TableCell sx={{ width: 76 }}>拡張子</TableCell>
              <TableCell>コンパイル / 実行コマンド</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {languages.map((lang) => (
              <TableRow key={lang.ext} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                <TableCell sx={{ py: 0.9, verticalAlign: 'top', fontWeight: 700, color: COLORS.textPrimary, fontSize: '0.84rem' }}>
                  {lang.name}
                </TableCell>
                <TableCell sx={{ py: 0.9, verticalAlign: 'top' }}>
                  <InlineCode>{lang.ext}</InlineCode>
                </TableCell>
                <TableCell sx={{ py: 0.9, verticalAlign: 'top' }}>
                  {lang.compileCmd && (
                    <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace', color: COLORS.textPrimary, mb: 0.25, wordBreak: 'break-all' }}>
                      Build: {lang.compileCmd}
                    </Typography>
                  )}
                  {lang.runCmd && (
                    <Typography variant="caption" sx={{ display: 'block', fontFamily: 'monospace', color: COLORS.textSecondary, wordBreak: 'break-all' }}>
                      Run: {lang.runCmd}
                    </Typography>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
    </Box>
  );
}