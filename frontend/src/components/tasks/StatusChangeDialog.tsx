import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import { LoadingButton } from '../common/LoadingButton';
import { StatusChip } from '../common/StatusChip';
import {
  STATUS_REASON_MAX,
  STATUS_REASON_MIN,
  TaskStatus,
} from '../../services/taskService';

export interface PendingTransition {
  taskId: string;
  taskTitle: string;
  fromStatus: TaskStatus;
  toStatus: TaskStatus;
}

interface StatusChangeDialogProps {
  transition: PendingTransition | null;
  saving: boolean;
  error?: string | null;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}

/**
 * Mandatory reason dialog shown for EVERY status change, including reopening a
 * completed task. Nothing is saved until the user confirms and the backend
 * accepts the transition.
 */
export const StatusChangeDialog = ({
  transition,
  saving,
  error,
  onCancel,
  onConfirm,
}: StatusChangeDialogProps) => {
  const [reason, setReason] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (transition) {
      setReason('');
      setTouched(false);
    }
  }, [transition]);

  const trimmed = reason.trim();
  const tooShort = trimmed.length < STATUS_REASON_MIN;
  const tooLong = trimmed.length > STATUS_REASON_MAX;
  const invalid = tooShort || tooLong;
  const isReopen = transition?.fromStatus === 'completed';

  return (
    <Dialog
      open={Boolean(transition)}
      onClose={saving ? undefined : onCancel}
      maxWidth="sm"
      fullWidth
      aria-labelledby="status-change-title"
    >
      <DialogTitle id="status-change-title">
        {isReopen ? 'Reopen Task' : 'Change Task Status'}
      </DialogTitle>
      <DialogContent dividers>
        {transition && (
          <Stack spacing={2.25}>
            <Box>
              <Typography variant="caption" color="text.secondary" fontWeight={600}>
                TASK
              </Typography>
              <Typography variant="subtitle1" fontWeight={600}>
                {transition.taskTitle}
              </Typography>
            </Box>
            <Stack direction="row" spacing={1.5} alignItems="center">
              <Box>
                <Typography variant="caption" color="text.secondary" display="block">
                  Current status
                </Typography>
                <StatusChip status={transition.fromStatus} />
              </Box>
              <ArrowForwardIcon color="action" sx={{ mt: 2 }} />
              <Box>
                <Typography variant="caption" color="text.secondary" display="block">
                  New status
                </Typography>
                <StatusChip status={transition.toStatus} />
              </Box>
            </Stack>
            {isReopen && (
              <Alert severity="warning" sx={{ py: 0.5 }}>
                This task is completed. Reopening it will clear its completion date.
              </Alert>
            )}
            <TextField
              label="Reason for this change"
              required
              autoFocus
              multiline
              minRows={3}
              value={reason}
              disabled={saving}
              onChange={(e) => setReason(e.target.value)}
              onBlur={() => setTouched(true)}
              placeholder="e.g. Additional changes requested by the project manager."
              error={touched && invalid}
              helperText={
                touched && tooShort
                  ? `Please enter at least ${STATUS_REASON_MIN} characters`
                  : touched && tooLong
                    ? `Please keep it under ${STATUS_REASON_MAX} characters`
                    : `${trimmed.length}/${STATUS_REASON_MAX} · recorded permanently in task history`
              }
              inputProps={{ maxLength: STATUS_REASON_MAX + 50 }}
            />
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <LoadingButton
          variant="contained"
          loading={saving}
          loadingText="Saving..."
          disabled={invalid}
          onClick={() => onConfirm(trimmed)}
        >
          Confirm
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
};
