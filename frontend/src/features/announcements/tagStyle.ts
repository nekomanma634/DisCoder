import { COLORS } from '../../constants/tokens';

export function getAnnouncementTagStyle(tag: string) {
  switch (tag) {
    case '更新':
    case 'アップデート':
      return { color: COLORS.success, borderColor: '#82cc99', bgcolor: '#f0fdf4' };
    case '告知':
    case 'お知らせ':
    case 'ニュース':
      return { color: COLORS.link, borderColor: '#80ccff', bgcolor: '#f0f7ff' };
    case '重要':
    case '緊急':
    case '障害':
      return { color: COLORS.danger, borderColor: '#ff8182', bgcolor: '#fff5f5' };
    case 'メンテ':
    case 'メンテナンス':
      return { color: COLORS.warning, borderColor: '#d4a72c', bgcolor: '#fffbeb' };
    case '雑用':
    default:
      return { color: COLORS.textSecondary, borderColor: COLORS.border, bgcolor: COLORS.bgSurface };
  }
}