import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  CircularProgress,
  Divider,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { AxiosError } from 'axios';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ChatPanel } from '../../components/chat/ChatPanel';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { isTaskOverdue, KANBAN_COLUMNS } from '../../components/tasks/KanbanBoard';
import { TaskHistoryTimeline } from '../../components/tasks/TaskHistoryTimeline';
import { usePermission } from '../../hooks/usePermission';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { useCanMoveTask, useTaskTransition } from '../../hooks/useTaskTransition';
import { chatService, ConversationItem } from '../../services/chatService';
import { joinRoom, leaveRoom } from '../../services/socket';
import { TaskDetail, TaskHistoryEntry, TaskItem, taskService, TaskStatus } from '../../services/taskService';

const TABS = ['overview', 'history', 'discussion'] as const;
type TabKey = (typeof TABS)[number];

const errMsg = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

export const TaskDetailsPage = () => {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();
  const canMoveTask = useCanMoveTask();

  const tab: TabKey = (TABS as readonly string[]).includes(searchParams.get('tab') ?? '')
    ? (searchParams.get('tab') as TabKey)
    : 'overview';

  const [task, setTask] = useState<TaskDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [history, setHistory] = useState<TaskHistoryEntry[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [conversation, setConversation] = useState<ConversationItem | null>(null);
  const [conversationError, setConversationError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const canReadHistory = hasPermission('task.history.read');
  const canChat = hasPermission('chat.task');

  const loadTask = useCallback(async () => {
    try {
      setTask(await taskService.getById(id));
      setNotFound(false);
    } catch (err) {
      if ((err as AxiosError).response?.status === 404) setNotFound(true);
      else showError(errMsg(err, 'Failed to load task'));
    } finally {
      setLoading(false);
    }
  }, [id, showError]);

  const loadHistory = useCallback(async () => {
    if (!canReadHistory) return;
    setHistoryLoading(true);
    try {
      setHistory(await taskService.getHistory(id));
    } catch (err) {
      showError(errMsg(err, 'Failed to load task history'));
    } finally {
      setHistoryLoading(false);
    }
  }, [id, canReadHistory, showError]);

  useEffect(() => {
    setLoading(true);
    void loadTask();
    void loadHistory();
  }, [loadTask, loadHistory]);

  useEffect(() => {
    if (tab !== 'discussion' || !canChat || conversation) return;
    chatService
      .getTaskConversation(id)
      .then((c) => {
        setConversation(c);
        setConversationError(null);
      })
      .catch((err) => setConversationError(errMsg(err, 'Task discussion is not available')));
  }, [tab, id, canChat, conversation]);

  const projectId = task?.projectId?._id;
  useEffect(() => {
    if (!projectId) return;
    void joinRoom('project:join', projectId);
    return () => leaveRoom('project:leave', projectId);
  }, [projectId]);

  useSocketEvent<{ taskId: string }>('task:status_changed', (p) => {
    if (p.taskId === id) {
      void loadTask();
      void loadHistory();
    }
  });

  const { requestMove, savingTaskId, dialog } = useTaskTransition(async () => {
    await Promise.all([loadTask(), loadHistory()]);
  });

  const addComment = async () => {
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      await taskService.addComment(id, commentText.trim());
      setCommentText('');
      await loadTask();
      showSuccess('Comment added');
    } catch (err) {
      showError(errMsg(err, 'Failed to add comment'));
    } finally {
      setPostingComment(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (notFound || !task) {
    return (
      <Box sx={{ maxWidth: 720 }}>
        <Alert severity="warning" sx={{ mb: 2 }}>
          This task does not exist or you do not have access to it.
        </Alert>
        <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/tasks')}>
          Back to tasks
        </Button>
      </Box>
    );
  }

  const movable = canMoveTask(task as TaskItem);

  return (
    <Box sx={{ maxWidth: 1100 }}>
      <Button startIcon={<ArrowBackIcon />} onClick={() => navigate('/tasks')} sx={{ mb: 1.5 }}>
        Tasks
      </Button>

      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 }, borderRadius: 2.5, mb: 2.5 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          justifyContent="space-between"
          alignItems={{ xs: 'flex-start', md: 'flex-start' }}
          spacing={2}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={600}>
              {task.projectId?.name} ({task.projectId?.code})
            </Typography>
            <Typography variant="h5" fontWeight={700} sx={{ wordBreak: 'break-word' }}>
              {task.title}
            </Typography>
            <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
              <StatusChip status={task.status} />
              <StatusChip status={task.priority} />
              {isTaskOverdue(task) && <StatusChip status="overdue" />}
            </Stack>
          </Box>
          {movable && (
            <TextField
              select
              size="small"
              label="Move to"
              value=""
              disabled={Boolean(savingTaskId)}
              onChange={(e) => requestMove(task, e.target.value as TaskStatus)}
              sx={{ minWidth: 200 }}
              helperText="A reason is required"
            >
              {KANBAN_COLUMNS.filter((c) => c.status !== task.status).map((c) => (
                <MenuItem key={c.status} value={c.status}>
                  {c.label}
                </MenuItem>
              ))}
            </TextField>
          )}
        </Stack>
        <Divider sx={{ my: 2 }} />
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          <Meta label="Assignee" value={task.assigneeId ? `${task.assigneeId.firstName} ${task.assigneeId.lastName}` : 'Unassigned'} />
          <Meta label="Reporter" value={task.reporterId ? `${task.reporterId.firstName} ${task.reporterId.lastName}` : '—'} />
          <Meta label="Due date" value={task.dueDate ? new Date(task.dueDate).toLocaleDateString() : 'No deadline'} />
          <Meta label="Created" value={new Date(task.createdAt).toLocaleDateString()} />
        </Box>
      </Paper>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>
        <Tabs
          value={tab}
          onChange={(_e, next: TabKey) => setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true })}
          sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tab value="overview" label="Overview" />
          {canReadHistory && <Tab value="history" label={`History (${Math.max(0, history.length)})`} />}
          {canChat && <Tab value="discussion" label="Discussion" />}
        </Tabs>

        {tab === 'overview' && (
          <Stack spacing={2.5} sx={{ p: { xs: 2, sm: 3 } }}>
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Description
              </Typography>
              <Typography variant="body2" color={task.description ? 'text.primary' : 'text.secondary'} sx={{ whiteSpace: 'pre-wrap' }}>
                {task.description || 'No description provided.'}
              </Typography>
            </Box>
            <Divider />
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Comments ({task.comments.length})
              </Typography>
              <List dense disablePadding>
                {task.comments.map((c) => (
                  <ListItem key={c._id} divider disableGutters alignItems="flex-start">
                    <Avatar sx={{ width: 28, height: 28, fontSize: 12, mr: 1.5, mt: 0.5 }}>
                      {c.authorId?.firstName?.[0]}
                      {c.authorId?.lastName?.[0]}
                    </Avatar>
                    <ListItemText
                      primary={c.content}
                      secondary={`${c.authorId?.firstName ?? ''} ${c.authorId?.lastName ?? ''} · ${new Date(c.createdAt).toLocaleString()}`}
                    />
                  </ListItem>
                ))}
              </List>
              <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder="Write a comment..."
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                />
                <LoadingButton
                  variant="contained"
                  size="small"
                  loading={postingComment}
                  disabled={!commentText.trim()}
                  onClick={addComment}
                >
                  Post
                </LoadingButton>
              </Stack>
            </Box>
          </Stack>
        )}

        {tab === 'history' && canReadHistory && (
          <Box sx={{ p: { xs: 2, sm: 3 } }}>
            {historyLoading && history.length === 0 ? (
              <CircularProgress size={24} />
            ) : (
              <TaskHistoryTimeline entries={history} />
            )}
          </Box>
        )}

        {tab === 'discussion' && canChat && (
          <Box>
            {conversationError ? (
              <Alert severity="info" sx={{ m: 2 }}>
                {conversationError}
              </Alert>
            ) : conversation ? (
              <ChatPanel conversationId={conversation._id} height={540} />
            ) : (
              <Box sx={{ p: 4, display: 'flex', justifyContent: 'center' }}>
                <CircularProgress size={24} />
              </Box>
            )}
          </Box>
        )}
      </Paper>

      {dialog}
    </Box>
  );
};

const Meta = ({ label, value }: { label: string; value: string }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" display="block">
      {label}
    </Typography>
    <Typography variant="body2" fontWeight={600}>
      {value}
    </Typography>
  </Box>
);
