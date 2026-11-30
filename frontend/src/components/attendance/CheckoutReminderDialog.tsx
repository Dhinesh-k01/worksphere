import { useEffect, useState } from 'react';
import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import AlarmOnOutlinedIcon from '@mui/icons-material/AlarmOnOutlined';
import VolumeOffOutlinedIcon from '@mui/icons-material/VolumeOffOutlined';
import { useNavigate } from 'react-router-dom';
import { notificationService } from '../../services/notificationAuditService';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { dismissCheckoutReminder } from '../../store/slices/notificationSlice';
import { startContinuousReminderSound, stopContinuousReminderSound } from '../../utils/notificationSound';

/** Global popup for the daily checkout reminder (rendered once in MainLayout). */
export const CheckoutReminderDialog = () => {
  const reminder = useAppSelector((s) => s.notifications.checkoutReminder);
  const soundEnabled = useAppSelector((s) => s.notifications.soundEnabled);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [soundPlaying, setSoundPlaying] = useState(false);

  useEffect(() => {
    if (!reminder) {
      stopContinuousReminderSound();
      setSoundPlaying(false);
      return;
    }
    if (soundEnabled) {
      setSoundPlaying(true);
      startContinuousReminderSound({
        enabled: true,
        durationMs: 30_000,
        onStopped: () => setSoundPlaying(false),
      });
    }
    return () => {
      stopContinuousReminderSound();
    };
  }, [reminder, soundEnabled]);

  const stopSoundManually = () => {
    stopContinuousReminderSound();
    setSoundPlaying(false);
  };

  const markRead = () => {
    if (reminder?.notificationId) {
      void notificationService.markAsRead(reminder.notificationId).catch(() => undefined);
    }
  };

  const dismiss = () => {
    stopSoundManually();
    markRead();
    dispatch(dismissCheckoutReminder());
  };

  return (
    <Dialog open={Boolean(reminder)} onClose={dismiss} maxWidth="xs" fullWidth aria-labelledby="checkout-reminder-title">
      <DialogTitle id="checkout-reminder-title">
        <Stack direction="row" spacing={1.25} alignItems="center">
          <AlarmOnOutlinedIcon color="warning" />
          <span>Checkout Reminder</span>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2">
          You are still marked as checked in
          {reminder?.checkInAt ? ` since ${new Date(reminder.checkInAt).toLocaleTimeString()}` : ''}. Please complete
          your attendance checkout and submit your EOD update.
        </Typography>
      </DialogContent>
      <DialogActions sx={{ justifyContent: 'space-between', px: 2 }}>
        <Box>
          {soundPlaying && (
            <Button
              size="small"
              color="warning"
              startIcon={<VolumeOffOutlinedIcon fontSize="small" />}
              onClick={stopSoundManually}
            >
              Mute Sound
            </Button>
          )}
        </Box>
        <Stack direction="row" spacing={1}>
          <Button onClick={dismiss}>Dismiss</Button>
          <Button
            variant="contained"
            onClick={() => {
              stopSoundManually();
              markRead();
              dispatch(dismissCheckoutReminder());
              navigate('/attendance?checkout=1');
            }}
          >
            Check Out Now
          </Button>
        </Stack>
      </DialogActions>
    </Dialog>
  );
};
