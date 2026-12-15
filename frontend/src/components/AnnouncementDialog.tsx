import {
  Avatar,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import MarkdownRenderer from './MarkdownRenderer';
import type { AnnouncementItem } from '../types/discoder';
import { formatDateTimeYmdHm } from '../utils/format';

export function getAnnouncementTagStyle(tag: string) {
  switch (tag) {
    case '更新':
    case 'アップデート':
      return { color: '#1a7f37', borderColor: '#82cc99', bgcolor: '#f0fdf4' };
    case '告知':
    case 'お知らせ':
    case 'ニュース':
      return { color: '#0969da', borderColor: '#80ccff', bgcolor: '#f0f7ff' };
    case '重要':
    case '緊急':
    case '障害':
      return { color: '#cf222e', borderColor: '#ff8182', bgcolor: '#fff5f5' };
    case 'メンテ':
    case 'メンテナンス':
      return { color: '#9a6700', borderColor: '#d4a72c', bgcolor: '#fffbeb' };
    case '雑用':
    default:
      return { color: '#57606a', borderColor: '#d0d7de', bgcolor: '#ffffff' };
  }
}

interface AnnouncementDialogProps {
  announcement: AnnouncementItem | null;
  onClose: () => void;
}

export default function AnnouncementDialog({ announcement, onClose }: AnnouncementDialogProps) {
  return (
    <Dialog
      open={announcement !== null}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      slotProps={{
        paper: {
          elevation: 0,
          sx: {
            borderRadius: 1.5,
            border: '1px solid #d0d7de',
            overflow: 'hidden',
          },
        },
      }}
    >
      {announcement && (() => {
        const tagStyle = getAnnouncementTagStyle(announcement.tag);
        return (
          <>
            <DialogTitle
              sx={{
                px: 2.5,
                py: 1.5,
                bgcolor: '#f6f8fa',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 1.5,
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, minWidth: 0 }}>
                <Box
                  component="span"
                  sx={{
                    px: 0.85,
                    py: 0.15,
                    borderRadius: 0.75,
                    border: '1px solid',
                    borderColor: tagStyle.borderColor,
                    bgcolor: tagStyle.bgcolor,
                    color: tagStyle.color,
                    fontSize: '0.72rem',
                    fontWeight: 600,
                    flexShrink: 0,
                  }}
                >
                  {announcement.tag}
                </Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 700, color: '#24292f' }}>
                  {announcement.title}
                </Typography>
              </Box>
              <IconButton size="small" onClick={onClose} aria-label="閉じる">
                <CloseIcon sx={{ fontSize: 18, color: '#57606a' }} />
              </IconButton>
            </DialogTitle>

            <DialogContent dividers sx={{ px: 2.5, py: 2.25, borderColor: '#d0d7de' }}>
              {/* 投稿日時・投稿者メタ情報 */}
              <Box
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 1,
                  pb: 1.5,
                  mb: 2,
                  borderBottom: '1px solid #eaeef2',
                }}
              >
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  {announcement.author_name && (
                    <>
                      <Avatar
                        src={announcement.author_avatar || undefined}
                        alt={announcement.author_name}
                        sx={{ width: 22, height: 22, fontSize: '0.7rem' }}
                      >
                        {announcement.author_name.slice(0, 1).toUpperCase()}
                      </Avatar>
                      <Typography variant="caption" sx={{ fontWeight: 600, color: '#24292f' }}>
                        {announcement.author_name}
                      </Typography>
                    </>
                  )}
                </Box>
                <Typography variant="caption" sx={{ fontFamily: 'monospace', color: '#57606a' }}>
                  投稿: {formatDateTimeYmdHm(announcement.published_at)}
                  {announcement.edited_at &&
                    ` (編集: ${formatDateTimeYmdHm(announcement.edited_at)})`}
                </Typography>
              </Box>

              {/* 本文（Markdownレンダリング） */}
              {announcement.body ? (
                <Box
                  sx={{
                    fontSize: '0.9rem',
                    color: '#24292f',
                    '& p:first-of-type': { mt: 0 },
                    '& p:last-of-type': { mb: 0 },
                  }}
                >
                  <MarkdownRenderer content={announcement.body} />
                </Box>
              ) : (
                <Typography variant="body2" sx={{ color: '#57606a' }}>
                  本文はありません。
                </Typography>
              )}

              {/* 添付画像がある場合 */}
              {announcement.images && announcement.images.length > 0 && (
                <Box sx={{ mt: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                  {announcement.images.map((url, idx) => (
                    <Box
                      key={`${announcement.id}-img-${idx}`}
                      component="img"
                      src={url}
                      alt={`添付画像 ${idx + 1}`}
                      sx={{
                        maxWidth: '100%',
                        maxHeight: 420,
                        objectFit: 'contain',
                        borderRadius: 1,
                        border: '1px solid #d0d7de',
                        bgcolor: '#f6f8fa',
                      }}
                    />
                  ))}
                </Box>
              )}
            </DialogContent>

            <DialogActions
              sx={{
                px: 2.5,
                py: 1.25,
                bgcolor: '#f6f8fa',
                justifyContent: announcement.discord_url ? 'space-between' : 'flex-end',
              }}
            >
              {announcement.discord_url && (
                <Button
                  component="a"
                  href={announcement.discord_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="small"
                  sx={{ color: '#0969da', textTransform: 'none' }}
                >
                  Discord で開く ↗
                </Button>
              )}
              <Button
                onClick={onClose}
                size="small"
                variant="outlined"
                sx={{
                  color: '#24292f',
                  borderColor: '#d0d7de',
                  bgcolor: '#ffffff',
                  '&:hover': { bgcolor: '#f3f4f6', borderColor: '#afb8c1' },
                }}
              >
                閉じる
              </Button>
            </DialogActions>
          </>
        );
      })()}
    </Dialog>
  );
}