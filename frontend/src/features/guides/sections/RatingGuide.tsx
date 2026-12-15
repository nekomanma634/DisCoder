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
import { RATING_TIERS } from '../../../constants/rating';
import { COLORS } from '../../../constants/tokens';
import { FormulaBox, InlineCode } from '../../../components/GuidePrimitives';

export default function RatingGuide() {
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
      <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.75 }}>
        小〜中規模コンテストでもレーティングが極端に乱高下しないよう、<strong>参加人数・参加者のレート帯・問題のAC率と配点</strong>を組み合わせた IRT ベースのハイブリッドモデルで算出します（初期内部レート <InlineCode>600</InlineCode>）。
      </Typography>

      {/* Step 1 */}
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 0.35 }}>
          1. 問題の推定難易度
        </Typography>
        <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.7 }}>
          参加人数 <InlineCode>N</InlineCode>、各参加者の内部レート <InlineCode>R_j</InlineCode>、問題 <InlineCode>p</InlineCode> の AC 人数 <InlineCode>AC_p</InlineCode> から、ラプラス平滑化を用いて実測難易度 <InlineCode>D_p^emp</InlineCode> を求め、配点ベースの事前難易度 <InlineCode>D_p^prior</InlineCode> と人数重みで合成します。
        </Typography>
        <FormulaBox
          tex={String.raw`\sum_{j=1}^{N} \frac{1}{1 + 10^{(D_p^{\mathrm{emp}} - R_j)/400}} = \frac{\mathrm{AC}_p + 0.5}{N + 1} N`}
        />
        <FormulaBox
          tex={String.raw`D_p = w_{\mathrm{emp}} D_p^{\mathrm{emp}} + (1 - w_{\mathrm{emp}}) D_p^{\mathrm{prior}}, \quad w_{\mathrm{emp}} = \frac{N}{N + 5}`}
        />
      </Box>

      {/* Step 2 */}
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 0.35 }}>
          2. パフォーマンス算出（相対順位 × 問題AC）
        </Typography>
        <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.7 }}>
          同点平均順位 <InlineCode>r_i</InlineCode> から求める相対パフォーマンス <InlineCode>P_rel</InlineCode> と、獲得点 <InlineCode>S_i</InlineCode>・平均配点 <InlineCode>s̄</InlineCode>・平均難易度 <InlineCode>D̄</InlineCode> から求める問題パフォーマンス <InlineCode>P_prob</InlineCode> を、参加人数に応じた比率で合成します（少人数ほど問題基準、大人数ほど相対順位基準）。
        </Typography>
        <FormulaBox
          tex={String.raw`0.5 + \sum_{j=1}^{N} \frac{1}{1 + 10^{(P_{\mathrm{rel}} - R_j)/400}} = r_i`}
        />
        <FormulaBox
          tex={String.raw`\frac{0.5\bar{s}}{1 + 10^{(\bar{D} - P_{\mathrm{prob}})/400}} + \sum_{p} \frac{s_p}{1 + 10^{(D_p - P_{\mathrm{prob}})/400}} = S_i + 0.25\bar{s}`}
        />
        <FormulaBox
          tex={String.raw`P = \mathrm{clamp}\!\left(w_{\mathrm{rel}} P_{\mathrm{rel}} + (1 - w_{\mathrm{rel}}) P_{\mathrm{prob}},\ -400,\ 3600\right), \quad w_{\mathrm{rel}} = \frac{N - 1}{N + 7}`}
        />
      </Box>

      {/* Step 3 */}
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 0.35 }}>
          3. 内部レートの更新
        </Typography>
        <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.7 }}>
          更新前の参加回数 <InlineCode>m</InlineCode>、参加人数重み <InlineCode>W_N</InlineCode>、現在の色レベルの安定係数 <InlineCode>c_stab</InlineCode> から学習率 <InlineCode>α</InlineCode> を決め、内部レートを更新します。
        </Typography>
        <FormulaBox
          tex={String.raw`\alpha = \frac{1}{0.6\min(m, 5) + 2} \cdot \frac{N}{N + 4} \cdot c_{\mathrm{stab}}`}
        />
        <FormulaBox
          tex={String.raw`R_{\mathrm{inner}}^{\mathrm{new}} = R_{\mathrm{inner}}^{\mathrm{old}} + \alpha \left(P - R_{\mathrm{inner}}^{\mathrm{old}}\right)`}
        />
      </Box>

      {/* Step 4 */}
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 0.35 }}>
          4. 表示レーティングへの変換
        </Typography>
        <Typography variant="body2" sx={{ color: COLORS.textSecondary, lineHeight: 1.7 }}>
          更新後の参加回数 <InlineCode>m&apos; = m + 1</InlineCode> に応じた立ち上がり補正を適用し、400未満は指数変換で正の値に丸めます。
        </Typography>
        <FormulaBox
          tex={String.raw`R_{\mathrm{raw}} = R_{\mathrm{inner}}^{\mathrm{new}} - 350 \times 0.6^{m' - 1}`}
        />
        <FormulaBox
          tex={String.raw`R_{\mathrm{display}} = \begin{cases} \mathrm{round}(R_{\mathrm{raw}}) & (R_{\mathrm{raw}} \ge 400) \\ \mathrm{round}\!\left(400 \cdot e^{(R_{\mathrm{raw}} - 400)/400}\right) & (R_{\mathrm{raw}} < 400) \end{cases}`}
        />
      </Box>

      {/* レート帯と安定係数テーブル */}
      <Box>
        <Typography variant="body2" sx={{ fontWeight: 700, color: COLORS.textPrimary, mb: 1 }}>
          レート帯・色・安定係数
        </Typography>
        <TableContainer sx={{ border: `1px solid ${COLORS.border}`, borderRadius: 1 }}>
          <Table size="small">
            <TableHead>
              <TableRow sx={{ bgcolor: COLORS.bgSubtle, '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.76rem', py: 0.75 } }}>
                <TableCell>ランク</TableCell>
                <TableCell align="right">レーティング範囲</TableCell>
                <TableCell align="right">安定係数 (c_stab)</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {RATING_TIERS.map((tier) => (
                <TableRow key={tier.name} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                  <TableCell sx={{ py: 0.75 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Box
                        sx={{
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          bgcolor: tier.color,
                          flexShrink: 0,
                        }}
                      />
                      <Typography variant="body2" sx={{ fontWeight: 600, color: tier.color }}>
                        {tier.name}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell align="right" sx={{ py: 0.75, fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textPrimary }}>
                    {tier.rangeLabel}
                  </TableCell>
                  <TableCell align="right" sx={{ py: 0.75, fontFamily: 'monospace', fontSize: '0.82rem', color: COLORS.textSecondary }}>
                    {tier.stability}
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