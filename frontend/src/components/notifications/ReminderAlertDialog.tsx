import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  InputAdornment,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import NotificationsActiveOutlinedIcon from '@mui/icons-material/NotificationsActiveOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import SnoozeOutlinedIcon from '@mui/icons-material/SnoozeOutlined';
import VolumeOffOutlinedIcon from '@mui/icons-material/VolumeOffOutlined';
import VolumeUpOutlinedIcon from '@mui/icons-material/VolumeUpOutlined';
import { useNavigate } from 'react-router-dom';
import { useToast } from '../common/ToastProvider';
import { useAuth } from '../../context/AuthContext';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { reminderService } from '../../services/reminderService';
import { useAppSelector } from '../../store/hooks';
import {
  startContinuousReminderSound,
  stopContinuousReminderSound,
} from '../../utils/notificationSound';

interface DueReminderPayload {
  _id: string;
  title: string;
  message?: string;
  actionUrl?: string;
  remindAt: string;
}

const DISMISSED_KEY = 'ws_dismissed_reminders';

const getDismissedIds = (): Set<string> => {
  try {
    const raw = sessionStorage.getItem(DISMISSED_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
};

const markDismissedId = (id: string) => {
  try {
    const ids = Array.from(getDismissedIds());
    sessionStorage.setItem(DISMISSED_KEY, JSON.stringify([...ids.slice(-49), id]));
  } catch {
    // ignore
  }
};

export const ReminderAlertDialog = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showSuccess, showError } = useToast();
  const soundEnabled = useAppSelector((s) => s.notifications.soundEnabled);

  const [active, setActive] = useState<DueReminderPayload | null>(null);
  const [busy, setBusy] = useState(false);
  const [mutedRing, setMutedRing] = useState(false);
  const [customMinutes, setCustomMinutes] = useState<string>('15');

  const openReminderAlert = useCallback((payload: DueReminderPayload) => {
    setActive((prev) => {
      if (prev?._id === payload._id) return prev;
      return payload;
    });
    setMutedRing(false);
    setCustomMinutes('15');
  }, []);

  useSocketEvent<DueReminderPayload>('reminder:due', (payload) => {
    if (!payload?._id) return;
    openReminderAlert(payload);
  });

  // Poll pending & snoozed reminders so due reminders alert immediately even before the 60s backend tick.
  useEffect(() => {
    if (!user) return;
    const checkDue = async () => {
      try {
        const [pendingRes, snoozedRes] = await Promise.all([
          reminderService.list({ status: 'pending', limit: 20 }),
          reminderService.list({ status: 'snoozed', limit: 20 }),
        ]);
        const now = Date.now();
        const dismissed = getDismissedIds();
        const due = [...pendingRes.items, ...snoozedRes.items].find((r) => {
          const targetTime = new Date(r.snoozedUntil || r.remindAt).getTime();
          return targetTime <= now && !dismissed.has(`${r._id}:${r.remindAt}`);
        });
        if (due) {
          openReminderAlert({
            _id: due._id,
            title: due.title,
            message: due.message,
            actionUrl: due.actionUrl,
            remindAt: due.snoozedUntil || due.remindAt,
          });
        }
      } catch {
        // ignore background poll errors
      }
    };

    void checkDue();
    const timer = window.setInterval(() => void checkDue(), 25_000);
    return () => window.clearInterval(timer);
  }, [user, openReminderAlert]);

  useEffect(() => {
    if (!active) {
      stopContinuousReminderSound();
      return;
    }
    if (!mutedRing) {
      startContinuousReminderSound({ enabled: soundEnabled, durationMs: 30_000 });
    }
    return () => stopContinuousReminderSound();
  }, [active, soundEnabled, mutedRing]);

  const handleClose = () => {
    if (active) markDismissedId(`${active._id}:${active.remindAt}`);
    stopContinuousReminderSound();
    setActive(null);
  };

  const handleSnooze = async (minutes: number) => {
    if (!active) return;
    setBusy(true);
    try {
      await reminderService.snooze(active._id, minutes);
      stopContinuousReminderSound();
      setActive(null);
      showSuccess(`Reminder snoozed for ${minutes >= 60 ? `${minutes / 60} hour` : `${minutes} minutes`}`);
    } catch {
      showError('Failed to snooze reminder');
    } finally {
      setBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!active) return;
    setBusy(true);
    try {
      await reminderService.cancel(active._id);
      stopContinuousReminderSound();
      setActive(null);
      showSuccess('Reminder cancelled');
    } catch {
      showError('Failed to cancel reminder');
    } finally {
      setBusy(false);
    }
  };

  if (!active) return null;

  return (
    <Dialog open={Boolean(active)} onClose={handleClose} maxWidth="xs" fullWidth>
      <DialogTitle sx={{ pb: 1 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Stack direction="row" spacing={1.25} alignItems="center">
            <Box
              sx={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                bgcolor: 'primary.main',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <NotificationsActiveOutlinedIcon fontSize="small" />
            </Box>
            <Box>
              <Typography variant="subtitle1" fontWeight={700}>
                Reminder Alert
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {new Date(active.remindAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </Typography>
            </Box>
          </Stack>
          <Tooltip title={mutedRing ? 'Unmute alert tune' : 'Mute alert tune'}>
            <IconButton
              size="small"
              color={mutedRing ? 'default' : 'primary'}
              aria-label={mutedRing ? 'Unmute alert tune' : 'Mute alert tune'}
              onClick={() => {
                setMutedRing((prev) => {
                  const next = !prev;
                  if (next) {
                    stopContinuousReminderSound();
                  } else {
                    startContinuousReminderSound({ enabled: true, durationMs: 30_000 });
                  }
                  return next;
                });
              }}
            >
              {mutedRing ? <VolumeOffOutlinedIcon fontSize="small" /> : <VolumeUpOutlinedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="h6" fontWeight={700} gutterBottom>
          {active.title}
        </Typography>
        {active.message && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
            {active.message}
          </Typography>
        )}
        {active.actionUrl && (
          <Button
            size="small"
            variant="outlined"
            endIcon={<OpenInNewOutlinedIcon fontSize="small" />}
            onClick={() => {
              const url = active.actionUrl!;
              handleClose();
              navigate(url);
            }}
          >
            Open Related Page
          </Button>
        )}
      </DialogContent>
      <DialogActions sx={{ px: 2.5, py: 1.5, flexDirection: 'column', alignItems: 'stretch', gap: 1.25 }}>
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <Button
            size="small"
            variant="outlined"
            startIcon={<SnoozeOutlinedIcon fontSize="small" />}
            disabled={busy}
            onClick={() => void handleSnooze(15)}
          >
            15m
          </Button>
          <Button
            size="small"
            variant="outlined"
            disabled={busy}
            onClick={() => void handleSnooze(60)}
          >
            +1h
          </Button>
          <TextField
            size="small"
            type="number"
            label="Custom"
            value={customMinutes}
            onChange={(e) => setCustomMinutes(e.target.value)}
            inputProps={{ min: 1, max: 1440 }}
            InputProps={{
              endAdornment: <InputAdornment position="end">m</InputAdornment>,
            }}
            sx={{ width: 118 }}
          />
          <Button
            size="small"
            variant="outlined"
            color="primary"
            disabled={busy || !(Number(customMinutes) >= 1 && Number(customMinutes) <= 1440)}
            onClick={() => void handleSnooze(Math.round(Number(customMinutes)))}
          >
            Snooze
          </Button>
        </Stack>
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          <Button size="small" color="error" disabled={busy} onClick={() => void handleCancel()}>
            Cancel
          </Button>
          <Button size="small" variant="contained" disabled={busy} onClick={handleClose}>
            Dismiss
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
};
