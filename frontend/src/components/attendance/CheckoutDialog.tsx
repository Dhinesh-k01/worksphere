import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { AxiosError } from 'axios';
import { LoadingButton } from '../common/LoadingButton';
import { useToast } from '../common/ToastProvider';
import {
  attendanceLeaveService,
  AttendanceRecord,
  AttendanceSettings,
  CheckoutResult,
  EodWorkUpdate,
} from '../../services/attendanceLeaveService';
import { EodPreview, eodService } from '../../services/eodService';
import { TASK_STATUS_LABELS, TaskStatus } from '../../services/taskService';

interface CheckoutDialogProps {
  open: boolean;
  todayRecord: AttendanceRecord | null;
  settings: AttendanceSettings | null;
  onClose: () => void;
  onCheckedOut: (result: CheckoutResult) => void;
  /** Called when the server says the user already checked out elsewhere. */
  onAlreadyCheckedOut: () => void;
}

const EMPTY: EodWorkUpdate = {
  workCompleted: '',
  currentProgress: '',
  pendingWork: '',
  blockers: '',
  additionalComments: '',
};

const FIELDS: Array<{ key: keyof EodWorkUpdate; label: string; placeholder: string }> = [
  { key: 'workCompleted', label: 'Work completed today', placeholder: 'What did you finish today?' },
  { key: 'currentProgress', label: 'Current progress', placeholder: 'Where are ongoing items at?' },
  { key: 'pendingWork', label: 'Pending work', placeholder: 'What is planned next?' },
  { key: 'blockers', label: 'Blockers or issues', placeholder: 'Anything blocking you?' },
  { key: 'additionalComments', label: 'Additional comments', placeholder: 'Optional notes for your managers' },
];

/**
 * Checkout + EOD submission. System-tracked task activity is shown read-only
 * and kept separate from the employee's own update; nothing is inferred as
 * completed work from task status alone.
 */
export const CheckoutDialog = ({
  open,
  todayRecord,
  settings,
  onClose,
  onCheckedOut,
  onAlreadyCheckedOut,
}: CheckoutDialogProps) => {
  const { showSuccess, showError, showInfo } = useToast();
  const [form, setForm] = useState<EodWorkUpdate>(EMPTY);
  const [preview, setPreview] = useState<EodPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);
  const required = Boolean(settings?.eodRequiredOnCheckout);

  useEffect(() => {
    if (!open) return;
    setForm(EMPTY);
    setTouched(false);
    setPreviewLoading(true);
    eodService
      .preview()
      .then(setPreview)
      .catch(() => setPreview(null))
      .finally(() => setPreviewLoading(false));
  }, [open]);

  const missingRequired = required && !form.workCompleted?.trim();
  const workedMinutes = todayRecord
    ? Math.max(0, Math.round((Date.now() - new Date(todayRecord.checkInAt).getTime()) / 60000))
    : 0;

  const submit = async () => {
    setTouched(true);
    if (missingRequired) return;
    setSubmitting(true);
    try {
      const eod = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [k, (v ?? '').trim() || undefined])
      ) as EodWorkUpdate;
      const hasAny = Object.values(eod).some(Boolean);
      const result = await attendanceLeaveService.checkOut({ eod: hasAny ? eod : undefined });
      showSuccess(
        result.eodReport?.alreadyExisted
          ? 'Checked out. Your EOD report for today was already generated.'
          : 'Checked out successfully. Your EOD report is being sent to your managers.'
      );
      onCheckedOut(result);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      if (axiosErr.response?.status === 409) {
        showInfo('You have already checked out (possibly from another tab or device).');
        onAlreadyCheckedOut();
        return;
      }
      showError(axiosErr.response?.data?.message || 'Check-out failed');
    } finally {
      setSubmitting(false);
    }
  };

  const activity = preview?.taskActivity;

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>Check Out &amp; End-of-Day Update</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2.5}>
          {todayRecord && (
            <Stack direction="row" spacing={3} flexWrap="wrap" useFlexGap>
              <Info label="Checked in" value={new Date(todayRecord.checkInAt).toLocaleTimeString()} />
              <Info label="Time worked so far" value={`${Math.floor(workedMinutes / 60)}h ${workedMinutes % 60}m`} />
              <Info label="Checkout time" value="Recorded by the server on submit" />
            </Stack>
          )}

          <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: '#F8FAFC' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="subtitle2" fontWeight={700}>
                System-tracked task activity (today)
              </Typography>
              <Chip size="small" label="Automatic · read only" variant="outlined" />
            </Stack>
            {previewLoading ? (
              <CircularProgress size={20} />
            ) : !activity ? (
              <Typography variant="body2" color="text.secondary">
                Task activity could not be loaded. It will still be included in the report.
              </Typography>
            ) : (
              <>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
                  <Chip size="small" label={`Assigned: ${activity.totalAssigned}`} />
                  <Chip size="small" color="success" label={`Completed today: ${activity.completedToday.length}`} />
                  <Chip size="small" color="info" label={`In progress: ${activity.inProgress.length}`} />
                  <Chip size="small" color="warning" label={`Moved to review: ${activity.movedToReview.length}`} />
                  <Chip size="small" label={`Pending: ${activity.pending.length}`} />
                  <Chip size="small" color="error" label={`Overdue: ${activity.overdue.length}`} />
                </Stack>
                {activity.statusChanges.length > 0 ? (
                  <Stack spacing={0.75}>
                    {activity.statusChanges.slice(0, 6).map((c, i) => (
                      <Typography key={`${c.taskId}-${i}`} variant="body2">
                        <strong>{c.taskTitle}</strong>:{' '}
                        {c.previousStatus ? TASK_STATUS_LABELS[c.previousStatus as TaskStatus] : '—'} →{' '}
                        {TASK_STATUS_LABELS[c.newStatus as TaskStatus] ?? c.newStatus}{' '}
                        <Typography component="span" variant="body2" color="text.secondary">
                          — “{c.reason}”
                        </Typography>
                      </Typography>
                    ))}
                    {activity.statusChanges.length > 6 && (
                      <Typography variant="caption" color="text.secondary">
                        +{activity.statusChanges.length - 6} more status changes
                      </Typography>
                    )}
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    No task status changes recorded today.
                  </Typography>
                )}
              </>
            )}
          </Paper>

          <Box>
            <Typography variant="subtitle2" fontWeight={700} gutterBottom>
              Your update {required ? '(required)' : '(recommended)'}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
              Written by you and sent with the report to your project manager, team leader and leadership.
            </Typography>
            <Divider sx={{ mb: 2 }} />
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
              {FIELDS.map((f) => (
                <TextField
                  key={f.key}
                  label={f.label}
                  placeholder={f.placeholder}
                  multiline
                  minRows={f.key === 'workCompleted' ? 3 : 2}
                  required={required && f.key === 'workCompleted'}
                  value={form[f.key] ?? ''}
                  disabled={submitting}
                  onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value.slice(0, 2000) }))}
                  error={touched && f.key === 'workCompleted' && missingRequired}
                  helperText={
                    touched && f.key === 'workCompleted' && missingRequired
                      ? 'Please describe the work you completed today'
                      : undefined
                  }
                  sx={f.key === 'workCompleted' ? { gridColumn: { md: '1 / -1' } } : undefined}
                />
              ))}
            </Box>
          </Box>

          {preview?.existingReport && (
            <Alert severity="info">
              An EOD report for today already exists ({preview.existingReport.status}). Checking out will not
              create a duplicate.
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          Cancel
        </Button>
        <LoadingButton variant="contained" loading={submitting} loadingText="Checking out..." onClick={submit}>
          Check Out &amp; Submit EOD
        </LoadingButton>
      </DialogActions>
    </Dialog>
  );
};

const Info = ({ label, value }: { label: string; value: string }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" display="block">
      {label}
    </Typography>
    <Typography variant="body2" fontWeight={600}>
      {value}
    </Typography>
  </Box>
);
