import { Button, ButtonProps, CircularProgress } from '@mui/material';

interface LoadingButtonProps extends ButtonProps {
  loading?: boolean;
  loadingText?: string;
}

export const LoadingButton = ({
  loading = false,
  loadingText,
  disabled,
  children,
  startIcon,
  ...rest
}: LoadingButtonProps) => {
  return (
    <Button
      {...rest}
      disabled={Boolean(disabled || loading)}
      startIcon={
        loading ? <CircularProgress size={16} color="inherit" /> : startIcon
      }
    >
      {loading && loadingText ? loadingText : children}
    </Button>
  );
};
