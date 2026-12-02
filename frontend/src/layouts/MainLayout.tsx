import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  AppBar,
  Avatar,
  Badge,
  Box,
  Button,
  Chip,
  Collapse,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Popover,
  Stack,
  Toolbar,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import CloudOffOutlinedIcon from '@mui/icons-material/CloudOffOutlined';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined';
import InstallMobileOutlinedIcon from '@mui/icons-material/InstallMobileOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import CircularProgress from '@mui/material/CircularProgress';
import Tooltip from '@mui/material/Tooltip';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { CheckoutReminderDialog } from '../components/attendance/CheckoutReminderDialog';
import { ReminderAlertDialog } from '../components/notifications/ReminderAlertDialog';
import { AppBreadcrumbs } from '../components/common/AppBreadcrumbs';
import { useToast } from '../components/common/ToastProvider';
import { OnboardingWelcomeModal } from '../components/onboarding/OnboardingWelcomeModal';
import { GuidedTourOverlay } from '../components/onboarding/GuidedTourOverlay';
import { GettingStartedDrawer } from '../components/onboarding/GettingStartedDrawer';
import {
  getCategorizedMenus,
  getMenuIcon,
  isMenuRouteActive,
  MENU_CATEGORIES,
} from '../config/menuRegistry';
import { getPermittedTourSteps } from '../config/onboardingTourConfig';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import { usePwa } from '../hooks/usePwa';
import {
  NotificationItem,
  notificationService,
} from '../services/notificationAuditService';
import { attendanceLeaveService } from '../services/attendanceLeaveService';
import { chatService } from '../services/chatService';
import { connectSocket, disconnectSocket } from '../services/socket';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import {
  bumpAttendanceVersion,
  dismissCheckoutReminder,
  incrementChatUnread,
  resetNotifications,
  setChatUnread,
  setUnreadCount,
  showCheckoutReminder,
} from '../store/slices/notificationSlice';
import {
  fetchOnboarding,
  replayOnboarding,
  resetOnboardingClientState,
  setActiveTourOpen,
  setChecklistDrawerOpen,
  setTourStepIndex,
  updateOnboarding,
} from '../store/slices/onboardingSlice';
import { setMobileDrawerOpen, toggleMobileDrawer } from '../store/slices/uiSlice';
import { initNotificationSound, playNotificationSound } from '../utils/notificationSound';

const DRAWER_WIDTH = 264;
const SIDEBAR_EXPANDED_KEY = 'ws_sidebar_expanded';

const loadInitialExpanded = (): Record<string, boolean> => {
  try {
    const raw = localStorage.getItem(SIDEBAR_EXPANDED_KEY);
    if (raw) return JSON.parse(raw) as Record<string, boolean>;
  } catch {
    // ignore
  }
  const defaults: Record<string, boolean> = {};
  for (const cat of MENU_CATEGORIES) defaults[cat.id] = false;
  return defaults;
};

export const MainLayout = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const dispatch = useAppDispatch();
  const mobileOpen = useAppSelector((state) => state.ui.mobileDrawerOpen);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
  const unreadCount = useAppSelector((state) => state.notifications.unreadCount);
  const chatUnread = useAppSelector((state) => state.notifications.chatUnread);
  const soundEnabled = useAppSelector((state) => state.notifications.soundEnabled);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { showSuccess, showActionToast, showInfo } = useToast();
  const { hasMenuKey, hasPermission, hasAnyPermission } = usePermission();
  const canChat = hasAnyPermission(['chat.project', 'chat.task']);

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoadingNotifs(true);
    try {
      const [count, list] = await Promise.all([
        notificationService.getUnreadCount(),
        notificationService.list({ page: 1, limit: 8 }),
      ]);
      dispatch(setUnreadCount(count));
      setNotifications(list.items);
    } catch {
      // ignore
    } finally {
      setLoadingNotifs(false);
    }
  }, [user, dispatch]);

  const loadChatUnread = useCallback(async () => {
    if (!user || !canChat) return;
    try {
      dispatch(setChatUnread(await chatService.getUnreadCount()));
    } catch {
      // ignore
    }
  }, [user, canChat, dispatch]);

  useEffect(() => {
    void loadNotifications();
    void loadChatUnread();
  }, [loadNotifications, loadChatUnread]);

  useEffect(() => {
    initNotificationSound();
  }, []);

  const { canInstall, promptInstall, isOnline, updateAvailable, applyUpdate } = usePwa();

  // Offline case: a checkout reminder sent while the user was away is shown
  // after login, but only if they are still checked in.
  useEffect(() => {
    if (!user || !hasPermission('attendance.checkin')) return;
    let cancelled = false;
    (async () => {
      try {
        const [res, today] = await Promise.all([
          notificationService.list({ page: 1, limit: 1, type: 'checkout_reminder', unreadOnly: 'true' }),
          attendanceLeaveService.getTodayAttendance(),
        ]);
        const reminder = res.items[0];
        if (cancelled || !reminder || !today || today.checkOutAt) return;
        const meta = (reminder.metadata ?? {}) as { dateKey?: string; checkInAt?: string };
        if (meta.dateKey && meta.dateKey !== today.dateKey) return;
        dispatch(
          showCheckoutReminder({
            notificationId: reminder._id,
            dateKey: meta.dateKey ?? today.dateKey,
            checkInAt: today.checkInAt,
          })
        );
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, hasPermission, dispatch]);

  useEffect(() => {
    if (!user) {
      disconnectSocket();
      return;
    }

    const socket = connectSocket();
    if (!socket) return;

    const handleNewNotification = (notif: NotificationItem) => {
      setNotifications((prev) => [notif, ...prev.filter((n) => n._id !== notif._id)].slice(0, 8));
      const meta = (notif.metadata ?? {}) as {
        playSound?: boolean;
        projectName?: string;
        assignedByName?: string;
        dueDateLabel?: string;
        priority?: string;
      };
      if (notif.type === 'checkout_reminder') return; // shown as a dialog instead
      if (meta.playSound || notif.type === 'task_assigned') {
        playNotificationSound({ enabled: soundEnabled, key: notif._id });
      }
      const detail =
        notif.type === 'task_assigned'
          ? `${notif.message} ${meta.projectName ? `Project: ${meta.projectName}. ` : ''}${meta.assignedByName ? `Assigned by ${meta.assignedByName}. ` : ''}${meta.priority ? `Priority: ${meta.priority}. ` : ''}${meta.dueDateLabel ? `Due: ${meta.dueDateLabel}.` : ''}`
          : notif.message;
      const text = `${notif.title}: ${detail}`;
      if (notif.actionUrl) {
        showActionToast(text, {
          actionLabel: notif.actionLabel ?? 'View',
          onAction: () => {
            void notificationService.markAsRead(notif._id).catch(() => undefined);
            navigate(notif.actionUrl!);
          },
        });
      } else {
        showInfo(text);
      }
    };

    const handleUnreadCount = (payload: { unreadCount: number }) => {
      dispatch(setUnreadCount(payload.unreadCount));
    };

    const handleChatActivity = (payload: { title: string; senderName: string; preview: string; conversationId: string }) => {
      dispatch(incrementChatUnread());
      if (!window.location.pathname.startsWith('/chat')) {
        showActionToast(`${payload.senderName} in ${payload.title}: ${payload.preview}`, {
          actionLabel: 'Open',
          onAction: () => navigate(`/chat?c=${payload.conversationId}`),
        });
      }
    };

    const handleChatUnread = (payload: { totalUnread: number }) => {
      dispatch(setChatUnread(payload.totalUnread));
    };

    const handleCheckoutReminder = (payload: {
      notificationId: string;
      dateKey: string;
      checkInAt?: string;
    }) => {
      dispatch(showCheckoutReminder(payload));
    };

    const handleAttendanceUpdated = (record: { checkOutAt?: string }) => {
      dispatch(bumpAttendanceVersion());
      if (record.checkOutAt) dispatch(dismissCheckoutReminder());
    };

    // After a reconnect, resynchronise counters that may have changed offline.
    const handleReconnect = () => {
      void loadNotifications();
      void loadChatUnread();
    };

    socket.on('notification:new', handleNewNotification);
    socket.on('notification:count', handleUnreadCount);
    socket.on('chat:activity', handleChatActivity);
    socket.on('chat:unread', handleChatUnread);
    socket.on('attendance:checkout_reminder', handleCheckoutReminder);
    socket.on('attendance:updated', handleAttendanceUpdated);
    socket.io.on('reconnect', handleReconnect);

    return () => {
      socket.off('notification:new', handleNewNotification);
      socket.off('notification:count', handleUnreadCount);
      socket.off('chat:activity', handleChatActivity);
      socket.off('chat:unread', handleChatUnread);
      socket.off('attendance:checkout_reminder', handleCheckoutReminder);
      socket.off('attendance:updated', handleAttendanceUpdated);
      socket.io.off('reconnect', handleReconnect);
    };
  }, [user, soundEnabled, showActionToast, showInfo, navigate, dispatch, loadNotifications, loadChatUnread]);

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead();
    showSuccess('All notifications marked as read');
    await loadNotifications();
  };

  const handleOpenNotification = async (n: NotificationItem) => {
    if (!n.isRead) {
      await notificationService.markAsRead(n._id).catch(() => undefined);
    }
    setNotifAnchor(null);
    if (n.actionUrl) navigate(n.actionUrl);
    await loadNotifications();
  };

  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>(loadInitialExpanded);

  const onboarding = useAppSelector((state) => state.onboarding);

  useEffect(() => {
    if (user) {
      void dispatch(fetchOnboarding());
    } else {
      dispatch(resetOnboardingClientState());
    }
  }, [user, dispatch]);

  const expandSidebarGroup = useCallback((groupId: string) => {
    setExpandedGroups((prev) => {
      if (prev[groupId]) return prev;
      const next = { ...prev, [groupId]: true };
      try {
        localStorage.setItem(SIDEBAR_EXPANDED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const permittedTourSteps = useMemo(() => {
    if (!onboarding.progress) return [];
    return getPermittedTourSteps(
      onboarding.progress.journey,
      hasPermission,
      hasAnyPermission,
      hasMenuKey
    );
  }, [onboarding.progress, hasPermission, hasAnyPermission, hasMenuKey]);

  const showWelcomeModal = Boolean(
    onboarding.loaded &&
      onboarding.progress &&
      !onboarding.progress.welcomeScreenCompleted &&
      !onboarding.activeTourOpen &&
      !onboarding.checklistDrawerOpen
  );

  const handleStartGuidedTour = async () => {
    await dispatch(
      updateOnboarding({
        welcomeScreenCompleted: true,
        tourStarted: true,
        tourDismissed: false,
        currentStep: 0,
      })
    );
    dispatch(setTourStepIndex(0));
    dispatch(setActiveTourOpen(true));
  };

  const handleOpenChecklistFromWelcome = async () => {
    await dispatch(updateOnboarding({ welcomeScreenCompleted: true }));
    dispatch(setChecklistDrawerOpen(true));
  };

  const handleDismissWelcome = async () => {
    await dispatch(
      updateOnboarding({
        welcomeScreenCompleted: true,
        tourDismissed: true,
      })
    );
  };

  const handleTourStepChange = (nextIndex: number, completedStepId?: string) => {
    dispatch(setTourStepIndex(nextIndex));
    void dispatch(
      updateOnboarding({
        tourStarted: true,
        currentStep: nextIndex,
        ...(completedStepId ? { completeStepId: completedStepId } : {}),
      })
    );
  };

  const handleTourSkip = () => {
    dispatch(setActiveTourOpen(false));
    if (isMobile) dispatch(setMobileDrawerOpen(false));
    void dispatch(updateOnboarding({ tourDismissed: true }));
  };

  const handleTourFinish = (lastStepId?: string) => {
    dispatch(setActiveTourOpen(false));
    if (isMobile) dispatch(setMobileDrawerOpen(false));
    void dispatch(
      updateOnboarding({
        tourCompleted: true,
        tourDismissed: false,
        ...(lastStepId ? { completeStepId: lastStepId } : {}),
      })
    );
  };

  const handleOpenHelpDrawer = () => {
    void dispatch(fetchOnboarding());
    dispatch(setChecklistDrawerOpen(true));
  };

  const visibleCategories = useMemo(() => {
    const groups = getCategorizedMenus();
    return groups
      .map(({ category, items }) => ({
        category,
        items: items.filter((item) => {
          if (item.permission && !hasPermission(item.permission)) return false;
          if (item.anyPermissions && !hasAnyPermission(item.anyPermissions)) return false;
          return hasMenuKey(item.id);
        }),
      }))
      .filter((group) => group.items.length > 0);
  }, [hasPermission, hasAnyPermission, hasMenuKey]);

  // Automatically expand the parent category of the active route.
  useEffect(() => {
    for (const { category, items } of visibleCategories) {
      if (items.some((item) => isMenuRouteActive(item, location.pathname))) {
        setExpandedGroups((prev) => {
          if (prev[category.id]) return prev;
          const next = { ...prev, [category.id]: true };
          try {
            localStorage.setItem(SIDEBAR_EXPANDED_KEY, JSON.stringify(next));
          } catch {
            // ignore
          }
          return next;
        });
      }
    }
  }, [location.pathname, visibleCategories]);

  const toggleGroup = (groupId: string) => {
    setExpandedGroups((prev) => {
      const next = { ...prev, [groupId]: !(prev[groupId] ?? false) };
      try {
        localStorage.setItem(SIDEBAR_EXPANDED_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const handleLogout = async () => {
    setProfileAnchor(null);
    disconnectSocket();
    dispatch(resetNotifications());
    await logout();
    navigate('/login', { replace: true });
  };

  const initials = user
    ? `${user.firstName?.[0] ?? ''}${user.lastName?.[0] ?? ''}`.toUpperCase()
    : 'WS';

  const drawerContent = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ px: 2.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Box
            sx={{
              width: 32,
              height: 32,
              borderRadius: 1.5,
              bgcolor: 'primary.main',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 700,
              fontSize: 16,
            }}
          >
            W
          </Box>
          <Box>
            <Typography variant="subtitle1" fontWeight={700} lineHeight={1.2}>
              WorkSphere
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Enterprise Operations
            </Typography>
          </Box>
        </Box>
      </Toolbar>
      <Divider />
      <List sx={{ px: 1.25, py: 1.5, flex: 1, overflowY: 'auto' }}>
        {visibleCategories.map(({ category, items }) => {
          const isOpen = expandedGroups[category.id] ?? false;
          const hasActiveChild = items.some((item) => isMenuRouteActive(item, location.pathname));
          return (
            <Box key={category.id} sx={{ mb: 1 }}>
              <ListItemButton
                data-tour={`menu-group-${category.id}`}
                onClick={() => toggleGroup(category.id)}
                sx={{
                  borderRadius: 1.5,
                  py: 0.75,
                  px: 1.25,
                  mb: 0.35,
                  bgcolor: hasActiveChild ? 'rgba(30, 64, 175, 0.08)' : 'rgba(15, 23, 42, 0.03)',
                  color: hasActiveChild ? 'primary.main' : 'text.primary',
                  '&:hover': {
                    bgcolor: hasActiveChild ? 'rgba(30, 64, 175, 0.12)' : 'rgba(15, 23, 42, 0.06)',
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 28, color: 'inherit' }}>
                  {getMenuIcon(category.iconKey)}
                </ListItemIcon>
                <ListItemText
                  primary={category.label}
                  primaryTypographyProps={{
                    fontSize: 11.5,
                    fontWeight: 700,
                    letterSpacing: '0.04em',
                    textTransform: 'uppercase',
                  }}
                />
                {isOpen ? <ExpandLessIcon sx={{ fontSize: 16 }} /> : <ExpandMoreIcon sx={{ fontSize: 16 }} />}
              </ListItemButton>
              <Collapse in={isOpen} timeout="auto" unmountOnExit={false}>
                <List
                  disablePadding
                  sx={{
                    ml: 1.5,
                    pl: 1,
                    borderLeft: '2px solid',
                    borderColor: hasActiveChild ? 'primary.light' : 'divider',
                  }}
                >
                  {items.map((item) => {
                    const isActive = isMenuRouteActive(item, location.pathname);
                    return (
                      <ListItem key={item.id} disablePadding sx={{ mb: 0.25 }}>
                        <ListItemButton
                          data-tour={`menu-${item.id}`}
                          selected={isActive}
                          onClick={() => {
                            navigate(item.route);
                            if (isMobile) dispatch(setMobileDrawerOpen(false));
                          }}
                          sx={{
                            borderRadius: 1.5,
                            py: 0.65,
                            pl: 1.25,
                            '&.Mui-selected': {
                              bgcolor: 'rgba(30, 64, 175, 0.09)',
                              color: 'primary.main',
                              '& .MuiListItemIcon-root': {
                                color: 'primary.main',
                              },
                            },
                          }}
                        >
                          <ListItemIcon sx={{ minWidth: 30 }}>
                            {item.route === '/chat' ? (
                              <Badge color="primary" badgeContent={chatUnread} max={99}>
                                {getMenuIcon(item.iconKey)}
                              </Badge>
                            ) : (
                              getMenuIcon(item.iconKey)
                            )}
                          </ListItemIcon>
                          <ListItemText
                            primary={item.label}
                            primaryTypographyProps={{
                              fontSize: 13,
                              fontWeight: isActive ? 600 : 400,
                            }}
                          />
                        </ListItemButton>
                      </ListItem>
                    );
                  })}
                </List>
              </Collapse>
            </Box>
          );
        })}
      </List>
      <Divider />
      {user && (
        <Box sx={{ p: 1.5, bgcolor: 'rgba(15, 23, 42, 0.02)' }}>
          <Stack direction="row" spacing={1.25} alignItems="center" justifyContent="space-between">
            <Stack
              direction="row"
              spacing={1.25}
              alignItems="center"
              sx={{ minWidth: 0, cursor: 'pointer' }}
              onClick={() => navigate('/profile')}
            >
              <Avatar
                src={user.profilePhotoUrl || undefined}
                sx={{
                  width: 34,
                  height: 34,
                  bgcolor: 'primary.main',
                  fontSize: 13,
                  fontWeight: 600,
                }}
              >
                {initials}
              </Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" fontWeight={600} noWrap>
                  {user.firstName} {user.lastName}
                </Typography>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ display: 'block', textTransform: 'capitalize' }}
                >
                  {user.roles[0]?.replace(/_/g, ' ') ?? 'user'}
                </Typography>
              </Box>
            </Stack>
            <IconButton
              size="small"
              color="error"
              aria-label="Logout"
              title="Logout"
              onClick={handleLogout}
            >
              <LogoutOutlinedIcon fontSize="small" />
            </IconButton>
          </Stack>
        </Box>
      )}
    </Box>
  );

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh', bgcolor: 'background.default' }}>
      <AppBar
        position="fixed"
        elevation={0}
        sx={{
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          ml: { md: `${DRAWER_WIDTH}px` },
          bgcolor: 'background.paper',
          color: 'text.primary',
          borderBottom: '1px solid',
          borderColor: 'divider',
        }}
      >
        <Toolbar sx={{ justifyContent: 'space-between' }}>
          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            {isMobile && (
              <IconButton
                color="inherit"
                edge="start"
                onClick={() => dispatch(toggleMobileDrawer())}
                sx={{ mr: 2 }}
                aria-label="Open navigation menu"
              >
                <MenuIcon />
              </IconButton>
            )}
            <Typography variant="h6" noWrap component="div" sx={{ fontSize: 16 }}>
              WorkSphere Platform
            </Typography>
          </Box>

          {user && (
            <Stack direction="row" spacing={1} alignItems="center">
              {!isOnline && (
                <Chip
                  icon={<CloudOffOutlinedIcon />}
                  label="Offline"
                  color="warning"
                  size="small"
                />
              )}
              {canInstall && (
                <Button
                  size="small"
                  variant="outlined"
                  startIcon={<InstallMobileOutlinedIcon />}
                  onClick={() => void promptInstall()}
                  sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
                >
                  Install App
                </Button>
              )}
              <Tooltip title="Help & Getting Started">
                <IconButton
                  size="small"
                  data-tour="help-button"
                  aria-label="Help and getting started"
                  onClick={handleOpenHelpDrawer}
                  sx={{
                    border: '1px solid',
                    borderColor: 'divider',
                    borderRadius: 2,
                  }}
                >
                  <Badge
                    variant="dot"
                    color="warning"
                    invisible={
                      !onboarding.loaded || onboarding.completionPercentage === 100
                    }
                  >
                    <HelpOutlineOutlinedIcon fontSize="small" />
                  </Badge>
                </IconButton>
              </Tooltip>

              <IconButton
                size="small"
                data-tour="notifications-button"
                aria-label="Notifications"
                onClick={(e) => {
                  setNotifAnchor(e.currentTarget);
                  void loadNotifications();
                }}
              >
                <Badge badgeContent={unreadCount} color="primary">
                  <NotificationsNoneOutlinedIcon fontSize="small" />
                </Badge>
              </IconButton>

              <Chip
                label={user.roles[0]?.replace('_', ' ') ?? 'user'}
                size="small"
                variant="outlined"
                sx={{ textTransform: 'capitalize', display: { xs: 'none', sm: 'inline-flex' } }}
              />

              <IconButton
                size="small"
                data-tour="user-profile-button"
                onClick={(e) => setProfileAnchor(e.currentTarget)}
                aria-label="User menu"
              >
                <Avatar
                  src={user.profilePhotoUrl || undefined}
                  sx={{
                    width: 32,
                    height: 32,
                    bgcolor: 'primary.main',
                    fontSize: 13,
                    fontWeight: 600,
                  }}
                >
                  {initials}
                </Avatar>
              </IconButton>
            </Stack>
          )}
        </Toolbar>
      </AppBar>

      <Popover
        open={Boolean(notifAnchor)}
        anchorEl={notifAnchor}
        onClose={() => setNotifAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Box sx={{ width: 340, p: 2 }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
            <Typography variant="subtitle2" fontWeight={600}>
              Notifications ({unreadCount} unread)
            </Typography>
            {unreadCount > 0 && (
              <Button size="small" onClick={handleMarkAllRead}>
                Mark all read
              </Button>
            )}
          </Stack>
          <Divider sx={{ mb: 1 }} />
          {loadingNotifs ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
              <CircularProgress size={24} />
            </Box>
          ) : notifications.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ py: 1 }}>
              You have no notifications.
            </Typography>
          ) : (
            <List dense disablePadding sx={{ maxHeight: 300, overflowY: 'auto' }}>
              {notifications.map((n) => (
                <ListItem
                  key={n._id}
                  disablePadding
                  divider
                  sx={{ bgcolor: n.isRead ? 'transparent' : 'rgba(30, 64, 175, 0.04)' }}
                >
                  <ListItemButton onClick={() => void handleOpenNotification(n)}>
                    <ListItemText
                      primary={
                        <Typography variant="body2" fontWeight={n.isRead ? 400 : 600}>
                          {n.title}
                        </Typography>
                      }
                      secondary={
                        <>
                          <Typography component="span" variant="caption" color="text.secondary" display="block">
                            {n.message}
                          </Typography>
                          <Typography component="span" variant="caption" color="text.disabled">
                            {new Date(n.createdAt).toLocaleString()}
                            {n.actionLabel ? ` · ${n.actionLabel}` : ''}
                          </Typography>
                        </>
                      }
                    />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          )}
          <Divider sx={{ mt: 1 }} />
          <Button
            fullWidth
            size="small"
            sx={{ mt: 1 }}
            onClick={() => {
              setNotifAnchor(null);
              navigate('/notifications');
            }}
          >
            View all notifications
          </Button>
        </Box>
      </Popover>

      <CheckoutReminderDialog />
      <ReminderAlertDialog />

      <Menu
        anchorEl={profileAnchor}
        open={Boolean(profileAnchor)}
        onClose={() => setProfileAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        slotProps={{
          paper: {
            sx: {
              width: 264,
              mt: 1,
              borderRadius: 2.5,
              border: '1px solid',
              borderColor: 'divider',
              boxShadow: '0 12px 28px rgba(15, 23, 42, 0.12)',
            },
          },
        }}
      >
        <Box sx={{ px: 2, py: 1.5, bgcolor: 'rgba(15, 23, 42, 0.02)' }}>
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Avatar
              src={user?.profilePhotoUrl || undefined}
              sx={{ width: 40, height: 40, bgcolor: 'primary.main', fontWeight: 700 }}
            >
              {initials}
            </Avatar>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="subtitle2" fontWeight={700} noWrap>
                {user?.firstName} {user?.lastName}
              </Typography>
              <Typography variant="caption" color="text.secondary" noWrap display="block">
                {user?.email}
              </Typography>
              <Chip
                size="small"
                label={user?.roles[0]?.replace(/_/g, ' ') ?? 'user'}
                variant="outlined"
                sx={{ mt: 0.5, height: 20, fontSize: 11, textTransform: 'capitalize' }}
              />
            </Box>
          </Stack>
        </Box>
        <Divider />
        <MenuItem
          sx={{ py: 1.1 }}
          onClick={() => {
            setProfileAnchor(null);
            navigate('/profile');
          }}
        >
          <ListItemIcon>
            <PersonOutlineIcon fontSize="small" />
          </ListItemIcon>
          Profile &amp; Settings
        </MenuItem>
        <MenuItem sx={{ py: 1.1, color: 'error.main' }} onClick={handleLogout}>
          <ListItemIcon sx={{ color: 'error.main' }}>
            <LogoutOutlinedIcon fontSize="small" />
          </ListItemIcon>
          Logout
        </MenuItem>
      </Menu>

      <Box
        component="nav"
        sx={{ width: { md: DRAWER_WIDTH }, flexShrink: { md: 0 } }}
      >
        <Drawer
          variant={isMobile ? 'temporary' : 'permanent'}
          open={isMobile ? mobileOpen : true}
          onClose={() => dispatch(setMobileDrawerOpen(false))}
          ModalProps={{ keepMounted: true }}
          sx={{
            '& .MuiDrawer-paper': {
              boxSizing: 'border-box',
              width: DRAWER_WIDTH,
              borderRight: '1px solid',
              borderColor: 'divider',
              bgcolor: 'background.paper',
            },
          }}
        >
          {drawerContent}
        </Drawer>
      </Box>

      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: { xs: 2, sm: 3 },
          width: { md: `calc(100% - ${DRAWER_WIDTH}px)` },
          mt: 8,
        }}
      >
        <AppBreadcrumbs />
        {updateAvailable && (
          <Alert
            severity="info"
            sx={{ mb: 2 }}
            action={
              <Button color="inherit" size="small" onClick={applyUpdate}>
                Reload
              </Button>
            }
          >
            A new version of WorkSphere is ready.
          </Alert>
        )}
        <Outlet />
      </Box>

      {onboarding.progress && (
        <>
          <OnboardingWelcomeModal
            open={showWelcomeModal}
            userName={user?.firstName}
            journey={onboarding.progress.journey}
            completionPercentage={onboarding.completionPercentage}
            saving={onboarding.saving}
            onStartTour={handleStartGuidedTour}
            onOpenChecklist={handleOpenChecklistFromWelcome}
            onExploreMyself={handleDismissWelcome}
            onSkip={handleDismissWelcome}
          />

          <GuidedTourOverlay
            open={onboarding.activeTourOpen}
            steps={permittedTourSteps}
            currentStepIndex={onboarding.tourStepIndex}
            currentPathname={location.pathname}
            onNavigate={(route) => navigate(route)}
            onExpandSidebarGroup={expandSidebarGroup}
            onEnsureMobileSidebar={(open) => dispatch(setMobileDrawerOpen(open))}
            onStepChange={handleTourStepChange}
            onSkip={handleTourSkip}
            onFinish={handleTourFinish}
          />

          <GettingStartedDrawer
            open={onboarding.checklistDrawerOpen}
            pathname={location.pathname}
            progress={onboarding.progress}
            checklist={onboarding.checklist}
            completionPercentage={onboarding.completionPercentage}
            recommendedNextStep={onboarding.recommendedNextStep}
            saving={onboarding.saving}
            onClose={() => dispatch(setChecklistDrawerOpen(false))}
            onNavigateToStep={(route) => navigate(route)}
            onReplayTour={() => void dispatch(replayOnboarding())}
            onResumeTour={() => dispatch(setActiveTourOpen(true))}
          />
        </>
      )}
    </Box>
  );
};
