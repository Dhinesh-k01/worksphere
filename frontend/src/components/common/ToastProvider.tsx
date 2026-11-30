import { ReactNode, useCallback, useMemo } from 'react';
import { Button, IconButton } from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import {
  SnackbarKey,
  SnackbarProvider,
  useSnackbar,
  VariantType,
} from 'notistack';

const ToastCloseButton = ({ snackbarKey }: { snackbarKey: SnackbarKey }) => {
  const { closeSnackbar } = useSnackbar();
  return (
    <IconButton
      size="small"
      color="inherit"
      aria-label="Close notification"
      onClick={() => closeSnackbar(snackbarKey)}
    >
      <CloseIcon fontSize="small" />
    </IconButton>
  );
};

export const ToastProvider = ({ children }: { children: ReactNode }) => {
  return (
    <SnackbarProvider
      maxSnack={3}
      autoHideDuration={4000}
      preventDuplicate
      anchorOrigin={{ vertical: 'top', horizontal: 'right' }}
      action={(snackbarKey) => <ToastCloseButton snackbarKey={snackbarKey} />}
    >
      {children}
    </SnackbarProvider>
  );
};

export const useToast = () => {
  const { enqueueSnackbar, closeSnackbar } = useSnackbar();

  const showToast = useCallback(
    (message: string, variant: VariantType = 'info') => {
      enqueueSnackbar(message, { variant });
    },
    [enqueueSnackbar]
  );

  const showSuccess = useCallback(
    (message: string) => showToast(message, 'success'),
    [showToast]
  );
  const showError = useCallback(
    (message: string) => showToast(message, 'error'),
    [showToast]
  );
  const showInfo = useCallback(
    (message: string) => showToast(message, 'info'),
    [showToast]
  );
  const showWarning = useCallback(
    (message: string) => showToast(message, 'warning'),
    [showToast]
  );

  /** Toast with a call-to-action button, e.g. "View Task". */
  const showActionToast = useCallback(
    (
      message: string,
      options: { actionLabel: string; onAction: () => void; variant?: VariantType }
    ) => {
      enqueueSnackbar(message, {
        variant: options.variant ?? 'info',
        autoHideDuration: 8000,
        preventDuplicate: false,
        action: (key) => (
          <>
            <Button
              color="inherit"
              size="small"
              sx={{ fontWeight: 700 }}
              onClick={() => {
                options.onAction();
                closeSnackbar(key);
              }}
            >
              {options.actionLabel}
            </Button>
            <ToastCloseButton snackbarKey={key} />
          </>
        ),
      });
    },
    [enqueueSnackbar, closeSnackbar]
  );

  return useMemo(
    () => ({ showToast, showSuccess, showError, showInfo, showWarning, showActionToast }),
    [showToast, showSuccess, showError, showInfo, showWarning, showActionToast]
  );
};
