import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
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
import { EmployeeItem, employeeService } from '../../services/employeeService';
import { joinRoom, leaveRoom } from '../../services/socket';
import {
  TaskAssignmentHistoryEntry,
  TaskDetail,
  TaskHistoryEntry,
  TaskItem,
  TaskPriority,
  taskService,
  TaskStatus,
} from '../../services/taskService';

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
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [editForm, setEditForm] = useState<{
    title: string;
    description: string;
    priority: TaskPriority;
    dueDate: string;
    assignedById: string;
    assigneeIds: string[];
    reassignmentReason: string;
  }>({
    title: '',
    description: '',
    priority: 'medium',
    dueDate: '',
    assignedById: '',
    assigneeIds: [],
    reassignmentReason: '',
  });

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

  useSocketEvent<{ _id?: string; taskId?: string }>('task:updated', (p) => {
    if (p._id === id || p.taskId === id) {
      void loadTask();
    }
  });

  useSocketEvent<{ taskId: string }>('task:assignment:changed', (p) => {
    if (p.taskId === id) {
      void loadTask();
    }
  });

  useSocketEvent<{ taskId: string }>('task:member:added', (p) => {
    if (p.taskId === id) {
      void loadTask();
    }
  });

  useSocketEvent<{ taskId: string }>('task:member:removed', (p) => {
    if (p.taskId === id) {
      void loadTask();
    }
  });

  const loadEmployees = useCallback(async () => {
    if (employees.length > 0) return;
    try {
      const res = await employeeService.list({ limit: 100 });
      setEmployees(res.items);
    } catch {
      // Non-critical if user lacks employee.read
    }
  }, [employees.length]);

  const openEditDialog = () => {
    if (!task) return;
    const assignedById = task.assignedBy?._id ?? task.reporterId?._id ?? '';
    const allAssigned = Array.from(
      new Set(
        [
          task.assigneeId?._id,
          ...(task.collaboratorIds ?? []).map((c) => c._id),
        ].filter((v): v is string => Boolean(v) && v !== assignedById)
      )
    );
    setEditForm({
      title: task.title,
      description: task.description ?? '',
      priority: task.priority,
      dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '',
      assignedById,
      assigneeIds: allAssigned,
      reassignmentReason: '',
    });
    void loadEmployees();
    setEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!task || !editForm.title.trim()) return;
    setSavingEdit(true);
    try {
      const [primaryAssignee, ...extraAssignees] = editForm.assigneeIds;
      await taskService.update(id, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        priority: editForm.priority,
        dueDate: editForm.dueDate || null,
        assignedBy: editForm.assignedById || null,
        assigneeId: primaryAssignee || null,
        collaboratorIds: extraAssignees,
        reassignmentReason: editForm.reassignmentReason.trim() || undefined,
      });
      setEditOpen(false);
      await loadTask();
      showSuccess('Task updated');
    } catch (err) {
      showError(errMsg(err, 'Failed to update task'));
    } finally {
      setSavingEdit(false);
    }
  };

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
          <Stack direction="row" spacing={1.5} alignItems="flex-start" flexWrap="wrap" useFlexGap>
            {task.canEdit && (
              <Button
                variant="outlined"
                size="small"
                startIcon={<EditOutlinedIcon />}
                onClick={openEditDialog}
                sx={{ height: 40, px: 2 }}
              >
                Edit Task
              </Button>
            )}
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
        </Stack>
        {!task.canEdit && (
          <Alert severity="info" icon={<LockOutlinedIcon fontSize="small" />} sx={{ mt: 2 }}>
            Read-only task details: You do not have permission to edit this task. Please contact the task assigner or project manager.
          </Alert>
        )}
        <Divider sx={{ my: 2 }} />
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' }, gap: 2 }}>
          <Meta
            label="Assigned To"
            value={
              [
                task.assigneeId ? `${task.assigneeId.firstName} ${task.assigneeId.lastName}` : null,
                ...(task.collaboratorIds ?? []).map((c) => `${c.firstName} ${c.lastName}`),
              ]
                .filter(Boolean)
                .join(', ') || 'Unassigned'
            }
          />
          <Meta
            label="Assigned By"
            value={
              task.assignedBy
                ? `${task.assignedBy.firstName} ${task.assignedBy.lastName}`
                : task.reporterId
                  ? `${task.reporterId.firstName} ${task.reporterId.lastName}`
                  : '—'
            }
          />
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
          <Stack spacing={3} sx={{ p: { xs: 2, sm: 3 } }}>
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Status History
              </Typography>
              {historyLoading && history.length === 0 ? (
                <CircularProgress size={24} />
              ) : (
                <TaskHistoryTimeline entries={history} />
              )}
            </Box>
            <Divider />
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Assignment &amp; Collaborator History ({task.assignmentHistory?.length ?? 0})
              </Typography>
              <AssignmentHistoryList entries={task.assignmentHistory ?? []} />
            </Box>
          </Stack>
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

      <Dialog open={editOpen} onClose={() => setEditOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Edit Task</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              label="Title"
              fullWidth
              size="small"
              value={editForm.title}
              onChange={(e) => setEditForm((p) => ({ ...p, title: e.target.value }))}
            />
            <TextField
              label="Description"
              fullWidth
              multiline
              rows={3}
              size="small"
              value={editForm.description}
              onChange={(e) => setEditForm((p) => ({ ...p, description: e.target.value }))}
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                select
                label="Priority"
                size="small"
                fullWidth
                value={editForm.priority}
                onChange={(e) => setEditForm((p) => ({ ...p, priority: e.target.value as TaskPriority }))}
              >
                {(['low', 'medium', 'high', 'urgent'] as TaskPriority[]).map((pr) => (
                  <MenuItem key={pr} value={pr}>
                    {pr.charAt(0).toUpperCase() + pr.slice(1)}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Due Date"
                type="date"
                size="small"
                fullWidth
                InputLabelProps={{ shrink: true }}
                value={editForm.dueDate}
                onChange={(e) => setEditForm((p) => ({ ...p, dueDate: e.target.value }))}
              />
            </Stack>
            <TextField
              select
              label="Assigned By"
              size="small"
              fullWidth
              value={editForm.assignedById}
              onChange={(e) => {
                const nextAssignedBy = e.target.value;
                setEditForm((p) => ({
                  ...p,
                  assignedById: nextAssignedBy,
                  assigneeIds: p.assigneeIds.filter((eid) => eid !== nextAssignedBy),
                }));
              }}
            >
              <MenuItem value="">Select Assigner</MenuItem>
              {employees.map((emp) => (
                <MenuItem key={emp._id} value={emp._id}>
                  {emp.firstName} {emp.lastName} ({emp.employeeCode})
                </MenuItem>
              ))}
            </TextField>
            <Box>
              <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
                Assigned To (select one or multiple employees)
              </Typography>
              <Select
                multiple
                fullWidth
                size="small"
                displayEmpty
                value={editForm.assigneeIds}
                onChange={(e) => {
                  const val = e.target.value;
                  setEditForm((p) => ({
                    ...p,
                    assigneeIds: typeof val === 'string' ? val.split(',') : val,
                  }));
                }}
                renderValue={(selected) => {
                  if (!selected || selected.length === 0) {
                    return (
                      <Typography variant="body2" color="text.secondary">
                        Unassigned
                      </Typography>
                    );
                  }
                  return (
                    <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                      {selected.map((empId) => {
                        const emp = employees.find((x) => x._id === empId);
                        return (
                          <Chip
                            key={empId}
                            size="small"
                            label={emp ? `${emp.firstName} ${emp.lastName}` : empId}
                          />
                        );
                      })}
                    </Stack>
                  );
                }}
              >
                {employees
                  .filter((emp) => emp._id !== editForm.assignedById)
                  .map((emp) => (
                    <MenuItem key={emp._id} value={emp._id}>
                      <Checkbox size="small" checked={editForm.assigneeIds.includes(emp._id)} />
                      <ListItemText
                        primary={`${emp.firstName} ${emp.lastName} (${emp.employeeCode})`}
                        secondary={emp.designation}
                      />
                    </MenuItem>
                  ))}
              </Select>
            </Box>
            {(editForm.assigneeIds[0] ?? '') !== (task.assigneeId?._id ?? '') && (
              <TextField
                label="Reason for Reassignment (optional)"
                size="small"
                fullWidth
                value={editForm.reassignmentReason}
                onChange={(e) => setEditForm((p) => ({ ...p, reassignmentReason: e.target.value }))}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditOpen(false)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            loading={savingEdit}
            disabled={!editForm.title.trim()}
            onClick={handleSaveEdit}
          >
            Save Changes
          </LoadingButton>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

const AssignmentHistoryList = ({ entries }: { entries: TaskAssignmentHistoryEntry[] }) => {
  if (entries.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No assignment changes recorded yet.
      </Typography>
    );
  }
  const personName = (p?: { firstName: string; lastName: string } | null) =>
    p ? `${p.firstName} ${p.lastName}` : 'Unassigned';

  return (
    <List dense disablePadding>
      {entries.map((entry) => {
        const actor = entry.changedByEmployeeId
          ? personName(entry.changedByEmployeeId)
          : entry.changedByUserId
            ? `${entry.changedByUserId.firstName} ${entry.changedByUserId.lastName}`
            : 'System';
        let summary = '';
        if (entry.action === 'assigned') {
          summary = `Assigned to ${personName(entry.newAssigneeId)}`;
        } else if (entry.action === 'reassigned') {
          summary = `Reassigned from ${personName(entry.previousAssigneeId)} to ${personName(entry.newAssigneeId)}`;
        } else if (entry.action === 'unassigned') {
          summary = `Unassigned (was ${personName(entry.previousAssigneeId)})`;
        } else if (entry.action === 'collaborator_added') {
          summary = `Added collaborator ${personName(entry.affectedEmployeeId)}`;
        } else {
          summary = `Removed collaborator ${personName(entry.affectedEmployeeId)}`;
        }
        return (
          <ListItem key={entry._id} divider disableGutters>
            <ListItemText
              primary={summary}
              secondary={`By ${actor} · ${new Date(entry.changedAt).toLocaleString()}${entry.reason ? ` · Reason: ${entry.reason}` : ''}`}
            />
          </ListItem>
        );
      })}
    </List>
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
