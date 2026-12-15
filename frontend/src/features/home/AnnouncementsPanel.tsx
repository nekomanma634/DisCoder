import { useState } from 'react';
import { Box, Typography } from '@mui/material';
import LoadingSpinner from '../../components/LoadingSpinner';
import Panel from '../../components/Panel';
import { COLORS, INLINE_LINK_SX } from '../../constants/tokens';
import type { AnnouncementItem } from '../../types/discoder';
import { formatDateOnlyOrDash } from '../../utils/format';
import { getAnnouncementTagStyle } from '../announcements/tagStyle';

const INITIAL_VISIBLE_COUNT = 6;

interface AnnouncementsPanelProps {
  announcements: AnnouncementItem[];
  loading: boolean;
  onSelect: (item: AnnouncementItem) => void;
}

export default function AnnouncementsPanel({
  announcements,
  loading,
  onSelect,
}: AnnouncementsPanelProps) {
  const [showAll, setShowAll] = useState(false);
  const visibleItems = showAll ? announcements : announcements.slice(0, INITIAL_VISIBLE_COUNT);

  return (
    <Panel
      title="お知らせ"
      action={
        announcements.length > INITIAL_VISIBLE_COUNT ? (
          <Typography
            component="button"
            type="button"
            onClick={() => setShowAll((prev) => !prev)}
            variant="caption"
            sx={{
              ...INLINE_LINK_SX,
              border: 0,
              p: 0,
              bgcolor: 'transparent',
              cursor: 'pointer',
            }}
          >
            {showAll ? '折りたたむ' : `すべて見る (${announcements.length}件)`}
          </Typography>
        ) : undefined
      }
    >
      {loading ? (
        <LoadingSpinner size={22} py={3} />
      ) : announcements.length === 0 ? (
        <Typography variant="body2" sx={{ px: 2, py: 2, color: COLORS.textSecondary }}>
          現在お知らせはありません。
        </Typography>
      ) : (
        <Box>
          {visibleItems.map((item, idx, arr) => {
            const tagStyle = getAnnouncementTagStyle(item.tag);
            return (
              <Box
                key={item.id}
                onClick={() => onSelect(item)}
                sx={{
                  px: 2,
                  py: 1.25,
                  display: 'flex',
                  alignItems: 'baseline',
                  gap: 1.5,
                  cursor: 'pointer',
                  borderBottom: idx < arr.length - 1 ? `1px solid ${COLORS.borderSubtle}` : 'none',
                  '&:hover': { bgcolor: COLORS.bgSubtle },
                  '&:hover .announcement-title': { color: COLORS.link, textDecoration: 'underline' },
                }}
              >
                <Typography
                  variant="caption"
                  sx={{ fontFamily: 'monospace', color: COLORS.textSecondary, flexShrink: 0 }}
                >
                  {formatDateOnlyOrDash(item.published_at)}
                </Typography>
                <Typography
                  variant="caption"
                  sx={{
                    px: 0.75,
                    py: 0.1,
                    borderRadius: 0.75,
                    border: '1px solid',
                    borderColor: tagStyle.borderColor,
                    bgcolor: tagStyle.bgcolor,
                    color: tagStyle.color,
                    fontSize: '0.7rem',
                    fontWeight: 600,
                    flexShrink: 0,
                    minWidth: 42,
                    textAlign: 'center',
                  }}
                >
                  {item.tag}
                </Typography>
                <Typography
                  className="announcement-title"
                  variant="body2"
                  sx={{ color: COLORS.textPrimary, lineHeight: 1.5 }}
                >
                  {item.title}
                </Typography>
              </Box>
            );
          })}
        </Box>
      )}
    </Panel>
  );
}