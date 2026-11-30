import { useCallback, useEffect, useState } from 'react';
import {
  AppBar,
  Avatar,
  Badge,
  Box,
  Button,
  Chip,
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
import MenuIcon from '@mui/icons-material/Menu';
import NotificationsNoneOutlinedIcon from '@mui/icons-material/NotificationsNoneOutlined';
import LogoutOutlinedIcon from '@mui/icons-material/LogoutOutlined';
import DashboardOutlinedIcon from '@mui/icons-material/DashboardOutlined';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import ApartmentOutlinedIcon from '@mui/icons-material/ApartmentOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import EventAvailableOutlinedIcon from '@mui/icons-material/EventAvailableOutlined';
import AssessmentOutlinedIcon from '@mui/icons-material/AssessmentOutlined';
import AdminPanelSettingsOutlinedIcon from '@mui/icons-material/AdminPanelSettingsOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import CircularProgress from '@mui/material/CircularProgress';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AppBreadcrumbs } from '../components/common/AppBreadcrumbs';
import { useToast } from '../components/common/ToastProvider';
import { useAuth } from '../context/AuthContext';
import { usePermission } from '../hooks/usePermission';
import {
  NotificationItem,
  notificationService,
} from '../services/notificationAuditService';
import { connectSocket, disconnectSocket } from '../services/socket';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { setMobileDrawerOpen, toggleMobileDrawer } from '../store/slices/uiSlice';

const DRAWER_WIDTH = 256;

const navItems = [
  { label: 'Dashboard', path: '/', icon: <DashboardOutlinedIcon fontSize="small" />, menuKey: 'dashboard', ready: true },
  { label: 'Employees', path: '/employees', icon: <PeopleOutlineIcon fontSize="small" />, menuKey: 'employees', permission: 'employee.read', ready: true },
  { label: 'Departments', path: '/departments', icon: <ApartmentOutlinedIcon fontSize="small" />, menuKey: 'departments', permission: 'department.read', ready: true },
  { label: 'Projects', path: '/projects', icon: <FolderOutlinedIcon fontSize="small" />, menuKey: 'projects', permission: 'project.read', ready: true },
  { label: 'Tasks', path: '/tasks', icon: <TaskAltOutlinedIcon fontSize="small" />, menuKey: 'tasks', permission: 'task.read', ready: true },
  { label: 'Attendance & Leave', path: '/attendance', icon: <EventAvailableOutlinedIcon fontSize="small" />, menuKey: 'attendance', permission: 'attendance.read', ready: true },
  { label: 'Analytics', path: '/analytics', icon: <AssessmentOutlinedIcon fontSize="small" />, menuKey: 'analytics', permission: 'reports.read', ready: true },
  { label: 'Roles & Permissions', path: '/roles', icon: <AdminPanelSettingsOutlinedIcon fontSize="small" />, menuKey: 'roles', permission: 'roles.manage', ready: true },
  { label: 'Audit Logs', path: '/audit-logs', icon: <HistoryOutlinedIcon fontSize="small" />, menuKey: 'audit', permission: 'audit.read', ready: true },
];

export const MainLayout = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const dispatch = useAppDispatch();
  const mobileOpen = useAppSelector((state) => state.ui.mobileDrawerOpen);
  const [profileAnchor, setProfileAnchor] = useState<HTMLElement | null>(null);
  const [notifAnchor, setNotifAnchor] = useState<HTMLElement | null>(null);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loadingNotifs, setLoadingNotifs] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuth();
  const { showInfo, showSuccess } = useToast();
  const { hasMenuKey, hasPermission } = usePermission();

  const loadNotifications = useCallback(async () => {
    if (!user) return;
    setLoadingNotifs(true);
    try {
      const [count, list] = await Promise.all([
        notificationService.getUnreadCount(),
        notificationService.list({ page: 1, limit: 8 }),
      ]);
      setUnreadCount(count);
      setNotifications(list.items);
    } catch {
      // ignore
    } finally {
      setLoadingNotifs(false);
    }
  }, [user]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  useEffect(() => {
    if (!user) {
      disconnectSocket();
      return;
    }

    const socket = connectSocket();
    if (!socket) return;

    const handleNewNotification = (notif: NotificationItem) => {
      setNotifications((prev) => [notif, ...prev].slice(0, 8));
      showInfo(`${notif.title}: ${notif.message}`);
    };

    const handleUnreadCount = (payload: { unreadCount: number }) => {
      setUnreadCount(payload.unreadCount);
    };

    socket.on('notification:new', handleNewNotification);
    socket.on('notification:count', handleUnreadCount);

    return () => {
      socket.off('notification:new', handleNewNotification);
      socket.off('notification:count', handleUnreadCount);
    };
  }, [user, showInfo]);

  const handleMarkAllRead = async () => {
    await notificationService.markAllAsRead();
    showSuccess('All notifications marked as read');
    await loadNotifications();
  };

  const handleMarkOneRead = async (id: string) => {
    await notificationService.markAsRead(id);
    await loadNotifications();
  };

  const visibleNavItems = navItems.filter((item) => {
    if (item.permission && !hasPermission(item.permission)) return false;
    return hasMenuKey(item.menuKey);
  });

  const handleLogout = async () => {
    setProfileAnchor(null);
    disconnectSocket();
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
      <List sx={{ px: 1.5, py: 2, flex: 1 }}>
        {visibleNavItems.map((item) => {
          const isActive = location.pathname === item.path;
          return (
            <ListItem key={item.path} disablePadding sx={{ mb: 0.5 }}>
              <ListItemButton
                disabled={!item.ready}
                selected={isActive}
                onClick={() => {
                  navigate(item.path);
                  if (isMobile) dispatch(setMobileDrawerOpen(false));
                }}
                sx={{
                  borderRadius: 1.5,
                  '&.Mui-selected': {
                    bgcolor: 'rgba(30, 64, 175, 0.08)',
                    color: 'primary.main',
                    '& .MuiListItemIcon-root': {
                      color: 'primary.main',
                    },
                  },
                }}
              >
                <ListItemIcon sx={{ minWidth: 36 }}>{item.icon}</ListItemIcon>
                <ListItemText
                  primary={item.label}
                  primaryTypographyProps={{ fontSize: 14, fontWeight: isActive ? 600 : 500 }}
                />
              </ListItemButton>
            </ListItem>
          );
        })}
      </List>
      <Divider />
      <Box sx={{ p: 2 }}>
        <Typography variant="caption" color="text.secondary" display="block">
          WorkSphere Platform
        </Typography>
        <Typography variant="caption" color="text.secondary">
          v1.0.0
        </Typography>
      </Box>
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
              <IconButton
                size="small"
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
                onClick={(e) => setProfileAnchor(e.currentTarget)}
                aria-label="User menu"
              >
                <Avatar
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
                  <ListItemButton onClick={() => !n.isRead && handleMarkOneRead(n._id)}>
                    <ListItemText
                      primary={
                        <Typography variant="body2" fontWeight={n.isRead ? 400 : 600}>
                          {n.title}
                        </Typography>
                      }
                      secondary={n.message}
                    />
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          )}
        </Box>
      </Popover>

      <Menu
        anchorEl={profileAnchor}
        open={Boolean(profileAnchor)}
        onClose={() => setProfileAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
        transformOrigin={{ vertical: 'top', horizontal: 'right' }}
      >
        <Box sx={{ px: 2, py: 1 }}>
          <Typography variant="subtitle2" fontWeight={600}>
            {user?.firstName} {user?.lastName}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {user?.email}
          </Typography>
        </Box>
        <Divider />
        <MenuItem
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
        <MenuItem onClick={handleLogout}>
          <ListItemIcon>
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
        <Outlet />
      </Box>
    </Box>
  );
};
