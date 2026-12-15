import {
  Box,
  IconButton,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Tabs,
  Tooltip,
  Typography,
} from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import ContentCopyIcon from '@mui/icons-material/ContentCopy';
import { COLORS } from '../../../constants/tokens';
import { ADMIN_COMMAND_SHEET, USER_COMMAND_SHEET } from '../data/guideData';

interface CommandsGuideProps {
  cmdTab: 'user' | 'admin';
  onTabChange: (tab: 'user' | 'admin') => void;
  copiedCmd: string | null;
  onCopy: (cmd: string) => void;
}

export default function CommandsGuide({
  cmdTab,
  onTabChange,
  copiedCmd,
  onCopy,
}: CommandsGuideProps) {
  const items = cmdTab === 'user' ? USER_COMMAND_SHEET : ADMIN_COMMAND_SHEET;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box sx={{ borderBottom: `1px solid ${COLORS.border}` }}>
        <Tabs
          value={cmdTab}
          onChange={(_, v: 'user' | 'admin') => onTabChange(v)}
          sx={{ minHeight: 38, '& .MuiTab-root': { minHeight: 38, py: 0.75, fontSize: '0.84rem', fontWeight: 600 } }}
        >
          <Tab value="user" label={`参加者向け (${USER_COMMAND_SHEET.length})`} />
          <Tab value="admin" label={`運営・管理者向け (${ADMIN_COMMAND_SHEET.length})`} />
        </Tabs>
      </Box>

      <TableContainer sx={{ border: `1px solid ${COLORS.border}`, borderRadius: 1 }}>
        <Table size="small">
          <TableHead sx={{ bgcolor: COLORS.bgSubtle }}>
            <TableRow sx={{ '& th': { color: COLORS.textSecondary, fontWeight: 600, fontSize: '0.76rem', py: 0.85 } }}>
              <TableCell sx={{ width: cmdTab === 'admin' ? '44%' : '46%' }}>コマンド</TableCell>
              {cmdTab === 'admin' && <TableCell align="center" sx={{ width: 72 }}>権限</TableCell>}
              <TableCell>用途</TableCell>
              <TableCell align="center" sx={{ width: 44 }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {items.map((item) => {
              const isCopied = copiedCmd === item.copyText;
              return (
                <TableRow key={item.syntax} hover sx={{ '&:last-child td': { borderBottom: 0 } }}>
                  <TableCell sx={{ py: 1, verticalAlign: 'top' }}>
                    <Typography
                      component="code"
                      sx={{
                        display: 'inline-block',
                        fontFamily: 'monospace',
                        fontSize: '0.78rem',
                        color: COLORS.textPrimary,
                        bgcolor: COLORS.bgSubtle,
                        border: `1px solid ${COLORS.border}`,
                        borderRadius: 0.75,
                        px: 0.75,
                        py: 0.25,
                        wordBreak: 'break-word',
                      }}
                    >
                      {item.syntax}
                    </Typography>
                  </TableCell>
                  {cmdTab === 'admin' && (
                    <TableCell align="center" sx={{ py: 1, verticalAlign: 'top' }}>
                      <Box
                        component="span"
                        sx={{
                          display: 'inline-block',
                          px: 0.7,
                          py: 0.1,
                          borderRadius: 0.75,
                          border: '1px solid',
                          borderColor: item.role === 'Admin' ? COLORS.danger : COLORS.warning,
                          color: item.role === 'Admin' ? COLORS.danger : COLORS.warning,
                          fontSize: '0.68rem',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {item.role}
                      </Box>
                    </TableCell>
                  )}
                  <TableCell sx={{ py: 1, verticalAlign: 'top', color: COLORS.textSecondary, fontSize: '0.82rem', lineHeight: 1.6 }}>
                    {item.desc}
                  </TableCell>
                  <TableCell align="center" sx={{ py: 0.75, verticalAlign: 'top' }}>
                    <Tooltip title={isCopied ? 'コピー済み' : 'コマンドをコピー'} arrow>
                      <IconButton size="small" onClick={() => onCopy(item.copyText)} sx={{ p: 0.5 }}>
                        {isCopied ? (
                          <CheckIcon sx={{ fontSize: 15, color: COLORS.success }} />
                        ) : (
                          <ContentCopyIcon sx={{ fontSize: 15, color: COLORS.textSecondary }} />
                        )}
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </TableContainer>

      <Typography variant="caption" sx={{ color: COLORS.textSecondary }}>
        ※ <code>[ ]</code> は省略可能なオプションです。グローバルコマンドの変更が Discord クライアントに反映されるまで最大数分かかる場合があります。
      </Typography>
    </Box>
  );
}