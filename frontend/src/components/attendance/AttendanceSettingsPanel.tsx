import { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  FormControlLabel,
  Paper,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { AxiosError } from 'axios';
import { LoadingButton } from '../common/LoadingButton';
import { useToast } from '../common/ToastProvider';
import { attendanceLeaveService, AttendanceSettings } from '../../services/attendanceLeaveService';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const AttendanceSettingsPanel = () => {
  const { showSuccess, showError } = useToast();
  const [settings, setSettings] = useState<AttendanceSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    attendanceLeaveService
      .getAttendanceSettings()
      .then(setSettings)
      .catch(() => showError('Failed to load attendance settings'));
  }, [showError]);

  if (!settings) {
    return (
      <Box sx={{ p: 4, display: 'flex', justifyContent: 'center' }}>
        <CircularProgress size={26} />
      </Box>
    );
  }

  const update = <K extends keyof AttendanceSettings>(key: K, value: AttendanceSettings[K]) =>
    setSettings((prev) => (prev ? { ...prev, [key]: value } : prev));

  const invalidOrder =
    settings.eodAutoGenerate && settings.eodAutoGenerateTime <= settings.checkoutReminderTime;

  const save = async () => {
    setSaving(true);
    try {
      const { timezone: _tz, ...payload } = settings;
      setSettings(await attendanceLeaveService.updateAttendanceSettings(payload));
      showSuccess('Attendance automation settings saved');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Stack spacing={2.5} sx={{ maxWidth: 760 }}>
      <Alert severity="info">
        All times use the organization timezone <strong>{settings.timezone}</strong>, not the server or browser
        timezone.
      </Alert>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="subtitle1" fontWeight={600} gutterBottom>
          Checkout reminder
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
          <FormControlLabel
            control={
              <Switch
                checked={settings.checkoutReminderEnabled}
                onChange={(e) => update('checkoutReminderEnabled', e.target.checked)}
              />
            }
            label="Remind employees who are still checked in"
          />
          <TextField
            type="time"
            size="small"
            label="Reminder time"
            value={settings.checkoutReminderTime}
            disabled={!settings.checkoutReminderEnabled}
            onChange={(e) => update('checkoutReminderTime', e.target.value)}
            InputLabelProps={{ shrink: true }}
            sx={{ width: 160 }}
          />
        </Stack>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5, mb: 1 }}>
          Working days
        </Typography>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          {DAYS.map((d, i) => {
            const active = settings.workingDays.includes(i);
            return (
              <Chip
                key={d}
                label={d}
                color={active ? 'primary' : 'default'}
                variant={active ? 'filled' : 'outlined'}
                onClick={() =>
                  update(
                    'workingDays',
                    active ? settings.workingDays.filter((x) => x !== i) : [...settings.workingDays, i]
                  )
                }
              />
            );
          })}
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2 }}>
        <Typography variant="subtitle1" fontWeight={600} gutterBottom>
          End-of-Day report policy
        </Typography>
        <Stack spacing={1.5}>
          <FormControlLabel
            control={
              <Switch
                checked={settings.eodRequiredOnCheckout}
                onChange={(e) => update('eodRequiredOnCheckout', e.target.checked)}
              />
            }
            label="Require an EOD work summary before checkout"
          />
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }}>
            <FormControlLabel
              control={
                <Switch
                  checked={settings.eodAutoGenerate}
                  onChange={(e) => update('eodAutoGenerate', e.target.checked)}
                />
              }
              label="Auto-generate EOD for employees who never check out"
            />
            <TextField
              type="time"
              size="small"
              label="Auto-generate at"
              value={settings.eodAutoGenerateTime}
              disabled={!settings.eodAutoGenerate}
              onChange={(e) => update('eodAutoGenerateTime', e.target.value)}
              InputLabelProps={{ shrink: true }}
              error={invalidOrder}
              helperText={invalidOrder ? 'Must be after the reminder time' : ' '}
              sx={{ width: 180 }}
            />
          </Stack>
        </Stack>
      </Paper>

      <Box>
        <LoadingButton
          variant="contained"
          loading={saving}
          disabled={invalidOrder || settings.workingDays.length === 0}
          onClick={save}
        >
          Save Settings
        </LoadingButton>
      </Box>
    </Stack>
  );
};
