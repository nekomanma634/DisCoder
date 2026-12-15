import { Box, CircularProgress } from '@mui/material';

interface LoadingSpinnerProps {
  size?: number;
  mt?: number;
  py?: number;
}

export default function LoadingSpinner({ size, mt, py }: LoadingSpinnerProps) {
  return (
    <Box sx={{ display: 'flex', justifyContent: 'center', mt, py }}>
      <CircularProgress size={size} />
    </Box>
  );
}