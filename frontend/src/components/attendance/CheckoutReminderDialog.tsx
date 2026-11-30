import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import AlarmOnOutlinedIcon from '@mui/icons-material/AlarmOnOutlined';
import { useNavigate } from 'react-router-dom';
import { notificationService } from '../../services/notificationAuditService';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { dismissCheckoutReminder } from '../../store/slices/notificationSlice';

/** Global popup for the daily checkout reminder (rendered once in MainLayout). */
export const CheckoutReminderDialog = () => {
  const reminder = useAppSelector((s) => s.notifications.checkoutReminder);
  const dispatch = useAppDispatch();
  const navigate = useNavigate();

  const markRead = () => {
    if (reminder?.notificationId) {
      void notificationService.markAsRead(reminder.notificationId).catch(() => undefined);
    }
  };

  const dismiss = () => {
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
      <DialogActions>
        <Button onClick={dismiss}>Dismiss</Button>
        <Button
          variant="contained"
          onClick={() => {
            markRead();
            dispatch(dismissCheckoutReminder());
            navigate('/attendance?checkout=1');
          }}
        >
          Check Out Now
        </Button>
      </DialogActions>
    </Dialog>
  );
};
