import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Avatar,
  Badge,
  Box,
  Chip,
  CircularProgress,
  Drawer,
  IconButton,
  InputAdornment,
  List,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import ForumOutlinedIcon from '@mui/icons-material/ForumOutlined';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import PeopleOutlineIcon from '@mui/icons-material/PeopleOutline';
import SearchIcon from '@mui/icons-material/Search';
import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import { AxiosError } from 'axios';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChatPanel } from '../../components/chat/ChatPanel';
import { ConversationMembersPanel } from '../../components/chat/ConversationMembersPanel';
import { StatusChip } from '../../components/common/StatusChip';
import { EmptyState } from '../../components/common/EmptyState';
import { useToast } from '../../components/common/ToastProvider';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { chatService, ConversationItem } from '../../services/chatService';

const timeLabel = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toDateString() === new Date().toDateString()
    ? d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleDateString(undefined, { day: '2-digit', month: 'short' });
};

export const ChatPage = () => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [membersOpen, setMembersOpen] = useState(!isMobile);
  const [memberCount, setMemberCount] = useState<number | null>(null);
  const selectedId = searchParams.get('c');

  const load = useCallback(async () => {
    try {
      const list = await chatService.listConversations();
      setConversations((prev) => [
        ...list,
        ...prev.filter((p) => !list.some((c) => c._id === p._id) && p._id === searchParams.get('c')),
      ]);
    } catch (err) {
      showError((err as AxiosError<{ message?: string }>).response?.data?.message || 'Failed to load conversations');
    } finally {
      setLoading(false);
    }
  }, [showError]);

  useEffect(() => {
    void load();
  }, [load]);

  // Deep link: /chat?projectId=... opens (and lazily creates) the project channel.
  useEffect(() => {
    const projectId = searchParams.get('projectId');
    if (!projectId) return;
    chatService
      .getProjectConversation(projectId)
      .then((c) => {
        // Keep it visible even if the user is not a listed participant (e.g. project.view_all).
        setConversations((prev) => (prev.some((x) => x._id === c._id) ? prev : [c, ...prev]));
        setSearchParams({ c: c._id }, { replace: true });
      })
      .catch(() => showError('You do not have access to this project chat'));
  }, [searchParams, setSearchParams, load, showError]);

  useSocketEvent<{ conversationId: string; preview: string; senderName: string; createdAt: string }>(
    'chat:activity',
    (p) => {
      setConversations((prev) => {
        const idx = prev.findIndex((c) => c._id === p.conversationId);
        if (idx === -1) {
          void load();
          return prev;
        }
        const updated: ConversationItem = {
          ...prev[idx],
          lastMessage: { senderName: p.senderName, preview: p.preview, messageType: 'text', createdAt: p.createdAt },
          lastMessageAt: p.createdAt,
          unreadCount: p.conversationId === selectedId ? 0 : prev[idx].unreadCount + 1,
        };
        return [updated, ...prev.filter((_, i) => i !== idx)];
      });
    }
  );

  useSocketEvent<{ conversationId?: string; revoked?: boolean }>(
    'conversation:member:updated',
    (p) => {
      void load();
      if (p.revoked && p.conversationId === selectedId) {
        showError('Your access to this conversation has been revoked.');
        setSearchParams({}, { replace: true });
      }
    }
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return conversations;
    return conversations.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.project?.name.toLowerCase().includes(q) ||
        c.project?.code.toLowerCase().includes(q)
    );
  }, [conversations, search]);

  const selected = conversations.find((c) => c._id === selectedId) ?? null;

  const markLocalRead = useCallback(() => {
    if (!selectedId) return;
    setConversations((prev) => prev.map((c) => (c._id === selectedId ? { ...c, unreadCount: 0 } : c)));
  }, [selectedId]);

  const list = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Box sx={{ p: 1.5 }}>
        <TextField
          size="small"
          fullWidth
          placeholder="Search conversations"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          InputProps={{
            startAdornment: (
              <InputAdornment position="start">
                <SearchIcon fontSize="small" />
              </InputAdornment>
            ),
          }}
        />
      </Box>
      <Box sx={{ flex: 1, overflowY: 'auto' }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={24} />
          </Box>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ForumOutlinedIcon fontSize="inherit" />}
            title="No conversations"
            description="Project channels appear here once you are added to a project. Task discussions appear after the first message."
          />
        ) : (
          <List disablePadding>
            {filtered.map((c) => (
              <ListItemButton
                key={c._id}
                selected={c._id === selectedId}
                onClick={() => setSearchParams({ c: c._id })}
                sx={{ py: 1.25, alignItems: 'flex-start' }}
              >
                <ListItemAvatar sx={{ minWidth: 48 }}>
                  <Badge color="primary" badgeContent={c.unreadCount} max={99} overlap="circular">
                    <Avatar sx={{ bgcolor: c.conversationType === 'project' ? 'primary.main' : 'secondary.main', width: 36, height: 36 }}>
                      {c.conversationType === 'project' ? (
                        <FolderOutlinedIcon fontSize="small" />
                      ) : (
                        <TaskAltOutlinedIcon fontSize="small" />
                      )}
                    </Avatar>
                  </Badge>
                </ListItemAvatar>
                <ListItemText
                  primary={
                    <Stack direction="row" justifyContent="space-between" spacing={1}>
                      <Typography variant="body2" fontWeight={c.unreadCount ? 700 : 600} noWrap>
                        {c.title}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ flexShrink: 0 }}>
                        {timeLabel(c.lastMessageAt)}
                      </Typography>
                    </Stack>
                  }
                  secondary={
                    <Box component="span" sx={{ display: 'block', mt: 0.25 }}>
                      <Stack direction="row" spacing={0.5} alignItems="center" sx={{ mb: 0.25 }}>
                        <Chip
                          size="small"
                          label={c.conversationType === 'project' ? 'Project' : 'Task'}
                          color={c.conversationType === 'project' ? 'primary' : 'secondary'}
                          variant="outlined"
                          sx={{ height: 18, fontSize: 10, fontWeight: 600 }}
                        />
                        {c.conversationType === 'task' && c.project?.code && (
                          <Typography variant="caption" color="text.secondary" noWrap>
                            {c.project.code}
                          </Typography>
                        )}
                      </Stack>
                      <Typography variant="caption" color="text.secondary" noWrap component="span" display="block">
                        {c.lastMessage
                          ? `${c.lastMessage.senderName}: ${c.lastMessage.preview}`
                          : c.conversationType === 'project'
                            ? `Project channel · ${c.project?.code ?? ''}`
                            : 'Task discussion'}
                      </Typography>
                    </Box>
                  }
                />
              </ListItemButton>
            ))}
          </List>
        )}
      </Box>
    </Box>
  );

  const pane = selected ? (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.25}
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: '1px solid',
          borderColor: 'divider',
          borderTop: '3px solid',
          borderTopColor: selected.conversationType === 'project' ? 'primary.main' : 'secondary.main',
          bgcolor:
            selected.conversationType === 'project'
              ? 'rgba(30, 64, 175, 0.03)'
              : 'rgba(124, 58, 237, 0.03)',
        }}
      >
        {isMobile && (
          <IconButton onClick={() => setSearchParams({})} aria-label="Back to conversations">
            <ArrowBackIcon />
          </IconButton>
        )}
        <Avatar
          sx={{
            bgcolor: selected.conversationType === 'project' ? 'primary.main' : 'secondary.main',
            width: 36,
            height: 36,
            flexShrink: 0,
          }}
        >
          {selected.conversationType === 'project' ? (
            <FolderOutlinedIcon fontSize="small" />
          ) : (
            <TaskAltOutlinedIcon fontSize="small" />
          )}
        </Avatar>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="subtitle1" fontWeight={700} noWrap>
            {selected.title}
          </Typography>
          <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
            <Chip
              size="small"
              label={selected.conversationType === 'project' ? 'Project Channel' : 'Task Discussion'}
              color={selected.conversationType === 'project' ? 'primary' : 'secondary'}
              variant="filled"
              sx={{ height: 20, fontSize: 11, fontWeight: 600 }}
            />
            {selected.task?.status && <StatusChip status={selected.task.status} />}
            {selected.project && (
              <Typography variant="caption" color="text.secondary" noWrap>
                Project: {selected.project.name} ({selected.project.code})
              </Typography>
            )}
          </Stack>
        </Box>
        {selected.task && (
          <Tooltip title="Open task details">
            <IconButton
              aria-label="Open task"
              onClick={() => navigate(`/tasks/${selected.task!._id}?tab=discussion`)}
            >
              <OpenInNewIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title={membersOpen ? 'Hide team members' : 'Show team members'}>
          <IconButton
            aria-label="Toggle team members"
            color={membersOpen ? 'primary' : 'default'}
            onClick={() => setMembersOpen((prev) => !prev)}
          >
            <Badge badgeContent={memberCount ?? undefined} color="primary" max={99}>
              <PeopleOutlineIcon fontSize="small" />
            </Badge>
          </IconButton>
        </Tooltip>
      </Stack>
      <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
        <Box sx={{ flex: 1, minWidth: 0, minHeight: 0 }}>
          <ChatPanel key={selected._id} conversationId={selected._id} height="100%" onRead={markLocalRead} />
        </Box>
        {!isMobile && membersOpen && (
          <Box
            sx={{
              width: 290,
              flexShrink: 0,
              borderLeft: '1px solid',
              borderColor: 'divider',
              minHeight: 0,
            }}
          >
            <ConversationMembersPanel
              key={selected._id}
              conversationId={selected._id}
              onClose={() => setMembersOpen(false)}
              onMembersLoaded={setMemberCount}
              onLeftGroup={() => {
                setSearchParams({}, { replace: true });
                void load();
              }}
            />
          </Box>
        )}
      </Box>
      {isMobile && (
        <Drawer
          anchor="right"
          open={membersOpen}
          onClose={() => setMembersOpen(false)}
          PaperProps={{ sx: { width: 300, maxWidth: '85vw' } }}
        >
          <ConversationMembersPanel
            key={selected._id}
            conversationId={selected._id}
            onClose={() => setMembersOpen(false)}
            onMembersLoaded={setMemberCount}
            onLeftGroup={() => {
              setMembersOpen(false);
              setSearchParams({}, { replace: true });
              void load();
            }}
          />
        </Drawer>
      )}
    </Box>
  ) : (
    <EmptyState
      icon={<ForumOutlinedIcon fontSize="inherit" />}
      title="Select a conversation"
      description="Choose a project channel or task discussion to start messaging."
    />
  );

  return (
    <Box sx={{ maxWidth: 1240 }}>
      <Box sx={{ mb: 2.5 }}>
        <Typography variant="h4" gutterBottom>
          Team Chat
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Discuss projects and tasks with your team in real time.
        </Typography>
      </Box>
      <Paper
        variant="outlined"
        sx={{
          borderRadius: 2.5,
          height: { xs: 'calc(100vh - 220px)', md: 'calc(100vh - 230px)' },
          minHeight: 480,
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', md: '320px 1fr' },
          overflow: 'hidden',
        }}
      >
        {(!isMobile || !selected) && (
          <Box sx={{ borderRight: { md: '1px solid' }, borderColor: 'divider', minHeight: 0 }}>{list}</Box>
        )}
        {(!isMobile || selected) && <Box sx={{ minHeight: 0 }}>{pane}</Box>}
      </Paper>
    </Box>
  );
};
