import { InputAdornment, TextField, type SxProps, type Theme } from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';

interface SearchFieldProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  sx?: SxProps<Theme>;
  compactIcon?: boolean;
  iconColor?: string;
}

export default function SearchField({
  value,
  onChange,
  placeholder,
  sx,
  compactIcon = false,
  iconColor,
}: SearchFieldProps) {
  return (
    <TextField
      size="small"
      placeholder={placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      sx={sx}
      slotProps={{
        input: {
          startAdornment: (
            <InputAdornment position="start">
              {compactIcon ? (
                <SearchIcon sx={{ fontSize: 16, color: iconColor }} />
              ) : (
                <SearchIcon fontSize="small" color="action" />
              )}
            </InputAdornment>
          ),
        },
      }}
    />
  );
}