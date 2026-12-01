import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddAlarmOutlinedIcon from '@mui/icons-material/AddAlarmOutlined';
import CancelOutlinedIcon from '@mui/icons-material/CancelOutlined';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import SnoozeOutlinedIcon from '@mui/icons-material/SnoozeOutlined';
import { AxiosError } from 'axios';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { NotificationItem, notificationService } from '../../services/notificationAuditService';
import {
  NotificationPreferenceItem,
  ReminderEntityType,
  ReminderItem,
  ReminderRecurrence,
  ReminderStatus,
  reminderService,
} from '../../services/reminderService';
import { useAppDispatch } from '../../store/hooks';
import { setUnreadCount } from '../../store/slices/notificationSlice';

export const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  task_assigned: 'Task assigned',
  task_status_changed: 'Task status',
  task_deadline: 'Deadline',
  leave_submitted: 'Leave request',
  leave_approved: 'Leave approved',
  leave_rejected: 'Leave rejected',
  leave_cancelled: 'Leave cancelled',
  project_assigned: 'Project',
  chat_message: 'Chat',
  eod_report: 'EOD report',
  checkout_reminder: 'Checkout reminder',
  reminder: 'Reminder',
  ticket_update: 'Ticket update',
  meeting_reminder: 'Meeting reminder',
  reimbursement_update: 'Reimbursement',
  timesheet_reminder: 'Timesheet reminder',
  system: 'System',
};

const RECURRENCE_OPTIONS: Array<{ value: ReminderRecurrence; label: string }> = [
  { value: 'none', label: 'One-time' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
];

const ENTITY_OPTIONS: Array<{ value: ReminderEntityType; label: string }> = [
  { value: 'general', label: 'General' },
  { value: 'task', label: 'Task' },
  { value: 'ticket', label: 'Ticket' },
  { value: 'meeting', label: 'Meeting' },
  { value: 'reimbursement', label: 'Reimbursement' },
  { value: 'timesheet', label: 'Timesheet' },
];

const REMINDER_STATUS_OPTIONS: Array<{ value: ReminderStatus; label: string }> = [
  { value: 'pending', label: 'Pending' },
  { value: 'snoozed', label: 'Snoozed' },
  { value: 'sent', label: 'Sent' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const NotificationsPage = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { showSuccess, showError } = useToast();

  const [activeTab, setActiveTab] = useState<'notifications' | 'reminders' | 'preferences'>(
    'notifications'
  );

  // Notifications state
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(20);
  const [type, setType] = useState('');
  const [unreadOnly, setUnreadOnly] = useState('');
  const [loading, setLoading] = useState(true);

  // Reminders state
  const [reminders, setReminders] = useState<ReminderItem[]>([]);
  const [remindersTotal, setRemindersTotal] = useState(0);
  const [reminderPage, setReminderPage] = useState(0);
  const [reminderLimit, setReminderLimit] = useState(10);
  const [reminderStatus, setReminderStatus] = useState<ReminderStatus | ''>('');
  const [remindersLoading, setRemindersLoading] = useState(false);

  // Create Reminder dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [remTitle, setRemTitle] = useState('');
  const [remMessage, setRemMessage] = useState('');
  const [remAt, setRemAt] = useState(() => {
    const d = new Date(Date.now() + 60 * 60_000);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  });
  const [remRecurrence, setRemRecurrence] = useState<ReminderRecurrence>('none');
  const [remEntityType, setRemEntityType] = useState<ReminderEntityType>('general');
  const [remActionUrl, setRemActionUrl] = useState('');

  // Preferences state
  const [prefs, setPrefs] = useState<NotificationPreferenceItem | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await notificationService.list({
        page: page + 1,
        limit,
        type: type || undefined,
        unreadOnly: unreadOnly === 'true' ? 'true' : undefined,
      });
      setItems(res.items);
      setTotal(res.meta.totalItems);
    } catch {
      showError('Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [page, limit, type, unreadOnly, showError]);

  const loadReminders = useCallback(async () => {
    setRemindersLoading(true);
    try {
      const res = await reminderService.list({
        page: reminderPage + 1,
        limit: reminderLimit,
        status: reminderStatus,
      });
      setReminders(res.items);
      setRemindersTotal(res.meta.totalItems);
    } catch {
      showError('Failed to load reminders');
    } finally {
      setRemindersLoading(false);
    }
  }, [reminderPage, reminderLimit, reminderStatus, showError]);

  const loadPreferences = useCallback(async () => {
    try {
      const data = await reminderService.getPreferences();
      setPrefs(data);
    } catch {
      showError('Failed to load notification preferences');
    }
  }, [showError]);

  useEffect(() => {
    if (activeTab === 'notifications') void loadNotifications();
    if (activeTab === 'reminders') void loadReminders();
    if (activeTab === 'preferences') void loadPreferences();
  }, [activeTab, loadNotifications, loadReminders, loadPreferences]);

  useSocketEvent('notification:new', () => {
    if (activeTab === 'notifications' && page === 0) void loadNotifications();
  });

  const openNotification = async (n: NotificationItem) => {
    if (!n.isRead) {
      await notificationService.markAsRead(n._id).catch(() => undefined);
      setItems((prev) => prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
    }
    if (n.actionUrl) navigate(n.actionUrl);
  };

  const markAll = async () => {
    await notificationService.markAllAsRead();
    dispatch(setUnreadCount(0));
    await loadNotifications();
  };

  const handleCreateReminder = async () => {
    if (remTitle.trim().length < 2) {
      showError('Reminder title is required');
      return;
    }
    setCreating(true);
    try {
      await reminderService.create({
        title: remTitle.trim(),
        message: remMessage.trim() || undefined,
        remindAt: new Date(remAt).toISOString(),
        recurrence: remRecurrence,
        entityType: remEntityType,
        actionUrl: remActionUrl.trim() || undefined,
      });
      showSuccess('Reminder scheduled');
      setCreateOpen(false);
      setRemTitle('');
      setRemMessage('');
      setRemActionUrl('');
      await loadReminders();
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to schedule reminder'
          : 'Failed to schedule reminder';
      showError(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleSnooze = async (id: string, minutes: number) => {
    try {
      await reminderService.snooze(id, minutes);
      showSuccess(`Reminder snoozed for ${minutes >= 60 ? `${minutes / 60}h` : `${minutes}m`}`);
      await loadReminders();
    } catch {
      showError('Failed to snooze reminder');
    }
  };

  const handleCancelReminder = async (id: string) => {
    try {
      await reminderService.cancel(id);
      showSuccess('Reminder cancelled');
      await loadReminders();
    } catch {
      showError('Failed to cancel reminder');
    }
  };

  const handleToggleMutedType = (typeKey: string) => {
    if (!prefs) return;
    const exists = prefs.mutedTypes.includes(typeKey);
    setPrefs({
      ...prefs,
      mutedTypes: exists
        ? prefs.mutedTypes.filter((t) => t !== typeKey)
        : [...prefs.mutedTypes, typeKey],
    });
  };

  const handleSavePreferences = async () => {
    if (!prefs) return;
    setSavingPrefs(true);
    try {
      const updated = await reminderService.updatePreferences({
        inAppEnabled: prefs.inAppEnabled,
        soundEnabled: prefs.soundEnabled,
        emailDigestEnabled: prefs.emailDigestEnabled,
        checkoutReminderEnabled: prefs.checkoutReminderEnabled,
        meetingReminderMinutes: Number(prefs.meetingReminderMinutes) || 15,
        quietHoursStart: prefs.quietHoursStart || '',
        quietHoursEnd: prefs.quietHoursEnd || '',
        mutedTypes: prefs.mutedTypes,
      });
      setPrefs(updated);
      showSuccess('Preferences saved');
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to save preferences'
          : 'Failed to save preferences';
      showError(msg);
    } finally {
      setSavingPrefs(false);
    }
  };

  return (
    <Box sx={{ width: '100%' }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        spacing={2}
        sx={{ mb: 2.5 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Notifications & Reminders
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage real-time alerts, scheduled reminders, and notification delivery preferences.
          </Typography>
        </Box>
        {activeTab === 'notifications' && (
          <Button variant="outlined" onClick={markAll} sx={{ alignSelf: { sm: 'center' } }}>
            Mark all as read
          </Button>
        )}
        {activeTab === 'reminders' && (
          <Button
            variant="contained"
            startIcon={<AddAlarmOutlinedIcon />}
            onClick={() => setCreateOpen(true)}
            sx={{ alignSelf: { sm: 'center' } }}
          >
            Schedule Reminder
          </Button>
        )}
      </Stack>

      <Tabs
        value={activeTab}
        onChange={(_, v) => setActiveTab(v)}
        sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
      >
        <Tab label="Notifications" value="notifications" />
        <Tab label="My Reminders" value="reminders" />
        <Tab label="Preferences" value="preferences" />
      </Tabs>

      {activeTab === 'notifications' && (
        <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ p: 2, maxWidth: 520 }}>
            <FilterSelect
              label="Type"
              value={type}
              allLabel="All types"
              options={Object.entries(NOTIFICATION_TYPE_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
              onChange={(v) => {
                setType(v);
                setPage(0);
              }}
            />
            <FilterSelect
              label="Read status"
              value={unreadOnly}
              allLabel="All"
              options={[{ value: 'true', label: 'Unread only' }]}
              onChange={(v) => {
                setUnreadOnly(v);
                setPage(0);
              }}
            />
          </Stack>
          {!loading && items.length === 0 ? (
            <EmptyState
              icon={<NotificationsNoneOutlinedIcon fontSize="inherit" />}
              title="No notifications"
              description="You're all caught up."
            />
          ) : (
            <List disablePadding sx={{ opacity: loading ? 0.6 : 1 }}>
              {items.map((n) => (
                <ListItemButton
                  key={n._id}
                  divider
                  onClick={() => void openNotification(n)}
                  sx={{
                    bgcolor: n.isRead ? 'transparent' : 'rgba(30, 64, 175, 0.04)',
                    alignItems: 'flex-start',
                  }}
                >
                  <ListItemText
                    primary={
                      <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                        {!n.isRead && (
                          <Box
                            sx={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              bgcolor: 'primary.main',
                            }}
                          />
                        )}
                        <Typography variant="body2" fontWeight={n.isRead ? 500 : 700}>
                          {n.title}
                        </Typography>
                        <Chip
                          size="small"
                          variant="outlined"
                          label={NOTIFICATION_TYPE_LABELS[n.type] ?? n.type}
                        />
                      </Stack>
                    }
                    secondary={
                      <>
                        <Typography component="span" variant="body2" color="text.secondary" display="block">
                          {n.message}
                        </Typography>
                        <Typography component="span" variant="caption" color="text.secondary">
                          {new Date(n.createdAt).toLocaleString()}
                          {n.actionLabel ? ` · ${n.actionLabel} →` : ''}
                        </Typography>
                      </>
                    }
                  />
                </ListItemButton>
              ))}
            </List>
          )}
          <TablePagination
            component="div"
            count={total}
            page={page}
            rowsPerPage={limit}
            rowsPerPageOptions={[10, 20, 50]}
            onPageChange={(_e, p) => setPage(p)}
            onRowsPerPageChange={(e) => {
              setLimit(Number(e.target.value));
              setPage(0);
            }}
          />
        </Paper>
      )}

      {activeTab === 'reminders' && (
        <Paper variant="outlined" sx={{ borderRadius: 2.5, p: 2 }}>
          <Stack direction="row" spacing={1.5} sx={{ mb: 2, maxWidth: 260 }}>
            <FilterSelect
              label="Status"
              value={reminderStatus}
              allLabel="All statuses"
              options={REMINDER_STATUS_OPTIONS}
              onChange={(v) => {
                setReminderStatus(v as ReminderStatus | '');
                setReminderPage(0);
              }}
            />
          </Stack>

          {!remindersLoading && reminders.length === 0 ? (
            <EmptyState
              icon={<AddAlarmOutlinedIcon fontSize="inherit" />}
              title="No scheduled reminders"
              description="Create a personal reminder for tasks, meetings, timesheets, or follow-ups."
            />
          ) : (
            <>
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Reminder</TableCell>
                      <TableCell>Category</TableCell>
                      <TableCell>Scheduled For</TableCell>
                      <TableCell>Recurrence</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {reminders.map((r) => (
                      <TableRow key={r._id} hover>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>
                            {r.title}
                          </Typography>
                          {r.message && (
                            <Typography variant="caption" color="text.secondary">
                              {r.message}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell sx={{ textTransform: 'capitalize' }}>{r.entityType}</TableCell>
                        <TableCell>{new Date(r.remindAt).toLocaleString()}</TableCell>
                        <TableCell sx={{ textTransform: 'capitalize' }}>{r.recurrence}</TableCell>
                        <TableCell>
                          <StatusChip status={r.status} />
                        </TableCell>
                        <TableCell align="right">
                          {r.status !== 'cancelled' && (
                            <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                              <Tooltip title="Snooze 15 min">
                                <IconButton size="small" onClick={() => void handleSnooze(r._id, 15)}>
                                  <SnoozeOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title="Snooze 1 hour">
                                <Button size="small" onClick={() => void handleSnooze(r._id, 60)}>
                                  +1h
                                </Button>
                              </Tooltip>
                              <Tooltip title="Cancel reminder">
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => void handleCancelReminder(r._id)}
                                >
                                  <CancelOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            </Stack>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={remindersTotal}
                page={reminderPage}
                rowsPerPage={reminderLimit}
                onPageChange={(_, p) => setReminderPage(p)}
                onRowsPerPageChange={(e) => {
                  setReminderLimit(Number(e.target.value));
                  setReminderPage(0);
                }}
              />
            </>
          )}
        </Paper>
      )}

      {activeTab === 'preferences' && prefs && (
        <Stack spacing={2.5}>
          <Paper variant="outlined" sx={{ borderRadius: 2.5, p: { xs: 2, sm: 3 } }}>
            <Typography variant="h6" gutterBottom>
              Delivery & Sound Channels
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Choose how WorkSphere notifies you about updates, reminders, and daily check-outs.
            </Typography>
            <Stack divider={<Divider flexItem />} spacing={0}>
              {[
                {
                  key: 'inAppEnabled' as const,
                  title: 'Real-time in-app notifications',
                  description: 'Show instant alerts in the notification bell and activity feed.',
                },
                {
                  key: 'soundEnabled' as const,
                  title: 'Notification & reminder alert sound',
                  description: 'Play an audio chime for new notifications and due reminder pop-ups.',
                },
                {
                  key: 'emailDigestEnabled' as const,
                  title: 'Daily email digest summary',
                  description: 'Receive a daily summary email of unread notifications and upcoming items.',
                },
                {
                  key: 'checkoutReminderEnabled' as const,
                  title: 'Daily attendance checkout reminder',
                  description: 'Prompt you to check out if your workday attendance is still open.',
                },
              ].map((item) => (
                <Stack
                  key={item.key}
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                  spacing={2}
                  sx={{ py: 1.5 }}
                >
                  <Box>
                    <Typography variant="subtitle2" fontWeight={600}>
                      {item.title}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {item.description}
                    </Typography>
                  </Box>
                  <Switch
                    checked={Boolean(prefs[item.key])}
                    onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                    inputProps={{ 'aria-label': item.title }}
                  />
                </Stack>
              ))}
            </Stack>
          </Paper>

          <Paper variant="outlined" sx={{ borderRadius: 2.5, p: { xs: 2, sm: 3 } }}>
            <Typography variant="h6" gutterBottom>
              Quiet Hours & Meeting Lead Time
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              Pause non-urgent alerts during off-hours and set how early meeting reminders fire.
            </Typography>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(3, 1fr)' },
                gap: 2,
              }}
            >
              <TextField
                type="time"
                label="Quiet Hours Start"
                value={prefs.quietHoursStart}
                onChange={(e) => setPrefs({ ...prefs, quietHoursStart: e.target.value })}
                InputLabelProps={{ shrink: true }}
                helperText="e.g. 22:00"
                fullWidth
              />
              <TextField
                type="time"
                label="Quiet Hours End"
                value={prefs.quietHoursEnd}
                onChange={(e) => setPrefs({ ...prefs, quietHoursEnd: e.target.value })}
                InputLabelProps={{ shrink: true }}
                helperText="e.g. 08:00"
                fullWidth
              />
              <TextField
                type="number"
                label="Meeting Reminder Lead Time (min)"
                value={prefs.meetingReminderMinutes}
                onChange={(e) =>
                  setPrefs({ ...prefs, meetingReminderMinutes: Number(e.target.value) })
                }
                inputProps={{ min: 0, max: 120 }}
                helperText="Minutes before a meeting starts (0–120)"
                fullWidth
              />
            </Box>
          </Paper>

          <Paper variant="outlined" sx={{ borderRadius: 2.5, p: { xs: 2, sm: 3 } }}>
            <Stack
              direction={{ xs: 'column', sm: 'row' }}
              justifyContent="space-between"
              alignItems={{ sm: 'center' }}
              spacing={1}
              sx={{ mb: 2 }}
            >
              <Box>
                <Typography variant="h6">Notification Categories</Typography>
                <Typography variant="body2" color="text.secondary">
                  Turn off categories you do not want to be alerted about.
                </Typography>
              </Box>
              {prefs.mutedTypes.length > 0 && (
                <Button
                  size="small"
                  onClick={() => setPrefs({ ...prefs, mutedTypes: [] })}
                >
                  Enable All ({prefs.mutedTypes.length} muted)
                </Button>
              )}
            </Stack>
            <Box
              sx={{
                display: 'grid',
                gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' },
                gap: 1.5,
              }}
            >
              {Object.entries(NOTIFICATION_TYPE_LABELS).map(([key, label]) => {
                const muted = prefs.mutedTypes.includes(key);
                return (
                  <Box
                    key={key}
                    sx={{
                      px: 1.75,
                      py: 1.25,
                      borderRadius: 2,
                      border: '1px solid',
                      borderColor: muted ? 'divider' : 'rgba(37, 99, 235, 0.35)',
                      bgcolor: muted ? 'rgba(148, 163, 184, 0.06)' : 'rgba(37, 99, 235, 0.04)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" fontWeight={600} noWrap>
                        {label}
                      </Typography>
                      <Typography
                        variant="caption"
                        color={muted ? 'text.secondary' : 'primary.main'}
                        fontWeight={500}
                      >
                        {muted ? 'Muted' : 'Active'}
                      </Typography>
                    </Box>
                    <Switch
                      size="small"
                      checked={!muted}
                      onChange={() => handleToggleMutedType(key)}
                      inputProps={{ 'aria-label': `Toggle ${label} notifications` }}
                    />
                  </Box>
                );
              })}
            </Box>
          </Paper>

          <Box sx={{ display: 'flex', justifyContent: 'flex-end' }}>
            <LoadingButton
              variant="contained"
              loading={savingPrefs}
              onClick={handleSavePreferences}
            >
              Save Preferences
            </LoadingButton>
          </Box>
        </Stack>
      )}

      {/* Create Reminder Dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Schedule Reminder</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField
              label="Title"
              value={remTitle}
              onChange={(e) => setRemTitle(e.target.value)}
              fullWidth
            />
            <TextField
              label="Message (Optional)"
              value={remMessage}
              onChange={(e) => setRemMessage(e.target.value)}
              multiline
              rows={2}
              fullWidth
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                type="datetime-local"
                label="Remind At"
                value={remAt}
                onChange={(e) => setRemAt(e.target.value)}
                InputLabelProps={{ shrink: true }}
                fullWidth
              />
              <TextField
                select
                label="Recurrence"
                value={remRecurrence}
                onChange={(e) => setRemRecurrence(e.target.value as ReminderRecurrence)}
                fullWidth
              >
                {RECURRENCE_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                select
                label="Category"
                value={remEntityType}
                onChange={(e) => setRemEntityType(e.target.value as ReminderEntityType)}
                fullWidth
              >
                {ENTITY_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Action Route (Optional)"
                value={remActionUrl}
                onChange={(e) => setRemActionUrl(e.target.value)}
                placeholder="/timesheets"
                fullWidth
              />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
          <LoadingButton variant="contained" loading={creating} onClick={handleCreateReminder}>
            Schedule
          </LoadingButton>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
