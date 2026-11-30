import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  TablePagination,
  Typography,
} from '@mui/material';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { useToast } from '../../components/common/ToastProvider';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { NotificationItem, notificationService } from '../../services/notificationAuditService';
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
  system: 'System',
};

export const NotificationsPage = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { showError } = useToast();
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(20);
  const [type, setType] = useState('');
  const [unreadOnly, setUnreadOnly] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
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

  useEffect(() => {
    void load();
  }, [load]);

  useSocketEvent('notification:new', () => {
    if (page === 0) void load();
  });

  const open = async (n: NotificationItem) => {
    if (!n.isRead) {
      await notificationService.markAsRead(n._id).catch(() => undefined);
      setItems((prev) => prev.map((x) => (x._id === n._id ? { ...x, isRead: true } : x)));
    }
    if (n.actionUrl) navigate(n.actionUrl);
  };

  const markAll = async () => {
    await notificationService.markAllAsRead();
    dispatch(setUnreadCount(0));
    await load();
  };

  return (
    <Box sx={{ maxWidth: 960 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} sx={{ mb: 3 }}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Notifications
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Your complete notification history. Notifications are kept for 180 days.
          </Typography>
        </Box>
        <Button variant="outlined" onClick={markAll} sx={{ alignSelf: { sm: 'center' } }}>
          Mark all as read
        </Button>
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ p: 2, maxWidth: 520 }}>
          <FilterSelect
            label="Type"
            value={type}
            allLabel="All types"
            options={Object.entries(NOTIFICATION_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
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
                onClick={() => void open(n)}
                sx={{ bgcolor: n.isRead ? 'transparent' : 'rgba(30, 64, 175, 0.04)', alignItems: 'flex-start' }}
              >
                <ListItemText
                  primary={
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                      {!n.isRead && <Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: 'primary.main' }} />}
                      <Typography variant="body2" fontWeight={n.isRead ? 500 : 700}>
                        {n.title}
                      </Typography>
                      <Chip size="small" variant="outlined" label={NOTIFICATION_TYPE_LABELS[n.type] ?? n.type} />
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
    </Box>
  );
};
