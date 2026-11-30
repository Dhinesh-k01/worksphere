import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Box,
  Button,
  Chip,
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
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import TableRowsOutlinedIcon from '@mui/icons-material/TableRowsOutlined';
import ViewKanbanOutlinedIcon from '@mui/icons-material/ViewKanbanOutlined';
import { AxiosError } from 'axios';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { EmployeeItem, employeeService } from '../../services/employeeService';
import { ProjectItem, projectService } from '../../services/projectService';
import {
  TaskDetail,
  TaskItem,
  TaskPriority,
  taskService,
  TaskStatus,
} from '../../services/taskService';
import { taskFormSchema } from '../../validators/schemas';

type TaskFormValues = z.infer<typeof taskFormSchema>;

const KANBAN_COLUMNS: Array<{ status: TaskStatus; label: string }> = [
  { status: 'todo', label: 'To Do' },
  { status: 'in_progress', label: 'In Progress' },
  { status: 'in_review', label: 'In Review' },
  { status: 'completed', label: 'Completed' },
];

const isTaskOverdue = (t: TaskItem) =>
  Boolean(t.dueDate && t.status !== 'completed' && new Date(t.dueDate) < new Date());

export const TasksPage = () => {
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [dueDateFrom, setDueDateFrom] = useState('');
  const [dueDateTo, setDueDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [detailTask, setDetailTask] = useState<TaskDetail | null>(null);
  const [commentText, setCommentText] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    mode: 'onTouched',
    defaultValues: {
      title: '',
      description: '',
      projectId: '',
      assigneeId: '',
      priority: 'medium',
      status: 'todo',
      dueDate: '',
    },
  });

  const loadTasks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await taskService.list({
        page: viewMode === 'kanban' ? 1 : page + 1,
        limit: viewMode === 'kanban' ? 100 : rowsPerPage,
        search: search || undefined,
        projectId: projectFilter || undefined,
        assigneeId: assigneeFilter || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        dueDateFrom: dueDateFrom || undefined,
        dueDateTo: dueDateTo || undefined,
      });
      setTasks(res.items);
      setTotalItems(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load tasks');
    } finally {
      setLoading(false);
    }
  }, [
    viewMode,
    page,
    rowsPerPage,
    search,
    projectFilter,
    assigneeFilter,
    statusFilter,
    priorityFilter,
    dueDateFrom,
    dueDateTo,
    showError,
  ]);

  const loadLookups = useCallback(async () => {
    try {
      const [projRes, empRes] = await Promise.all([
        projectService.list({ page: 1, limit: 100 }),
        hasPermission('employee.read')
          ? employeeService.list({ page: 1, limit: 100 })
          : Promise.resolve({ items: [] as EmployeeItem[] }),
      ]);
      setProjects(projRes.items);
      setEmployees(empRes.items);
    } catch {
      // ignore
    }
  }, [hasPermission]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  useEffect(() => {
    void loadLookups();
  }, [loadLookups]);

  const onCreateTask = async (values: TaskFormValues) => {
    try {
      await taskService.create({
        title: values.title.trim(),
        description: values.description?.trim(),
        projectId: values.projectId,
        assigneeId: values.assigneeId || null,
        priority: values.priority,
        status: values.status,
        dueDate: values.dueDate || null,
      });
      showSuccess('Task created successfully');
      setFormOpen(false);
      await loadTasks();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to create task');
    }
  };

  const handleStatusChange = async (taskId: string, nextStatus: TaskStatus) => {
    try {
      await taskService.updateStatus(taskId, nextStatus);
      showSuccess('Task status updated');
      await loadTasks();
      if (detailTask && detailTask._id === taskId) {
        const refreshed = await taskService.getById(taskId);
        setDetailTask(refreshed);
      }
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to update status');
    }
  };

  const openDetail = async (id: string) => {
    try {
      const detail = await taskService.getById(id);
      setDetailTask(detail);
      setCommentText('');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load task details');
    }
  };

  const handleAddComment = async () => {
    if (!detailTask || !commentText.trim()) return;
    setPostingComment(true);
    try {
      await taskService.addComment(detailTask._id, commentText.trim());
      setCommentText('');
      const refreshed = await taskService.getById(detailTask._id);
      setDetailTask(refreshed);
      showSuccess('Comment added');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to add comment');
    } finally {
      setPostingComment(false);
    }
  };

  const columns: DataTableColumn<TaskItem>[] = [
    {
      id: 'title',
      label: 'Task',
      render: (row) => (
        <Box>
          <Typography
            variant="body2"
            fontWeight={600}
            sx={{ cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
            onClick={() => openDetail(row._id)}
          >
            {row.title}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.projectId?.name ?? '—'}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'assignee',
      label: 'Assignee',
      render: (row) =>
        row.assigneeId
          ? `${row.assigneeId.firstName} ${row.assigneeId.lastName}`
          : 'Unassigned',
    },
    {
      id: 'priority',
      label: 'Priority',
      render: (row) => <StatusChip status={row.priority} />,
    },
    {
      id: 'dueDate',
      label: 'Due Date',
      render: (row) => {
        if (!row.dueDate) return '—';
        const overdue = isTaskOverdue(row);
        return (
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="body2">
              {new Date(row.dueDate).toLocaleDateString()}
            </Typography>
            {overdue && <StatusChip status="overdue" />}
          </Stack>
        );
      },
    },
    {
      id: 'status',
      label: 'Status',
      render: (row) =>
        hasPermission('task.update') ? (
          <TextField
            select
            size="small"
            value={row.status}
            onChange={(e) => handleStatusChange(row._id, e.target.value as TaskStatus)}
          >
            {KANBAN_COLUMNS.map((c) => (
              <MenuItem key={c.status} value={c.status}>
                {c.label}
              </MenuItem>
            ))}
          </TextField>
        ) : (
          <StatusChip status={row.status} />
        ),
    },
  ];

  return (
    <Box sx={{ maxWidth: 1240 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Tasks
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage project tasks across Table and Kanban board views.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.5} alignItems="center">
          <ToggleButtonGroup
            size="small"
            exclusive
            value={viewMode}
            onChange={(_e, next) => {
              if (next) setViewMode(next);
            }}
          >
            <ToggleButton value="table">
              <TableRowsOutlinedIcon fontSize="small" sx={{ mr: 0.5 }} />
              Table
            </ToggleButton>
            <ToggleButton value="kanban">
              <ViewKanbanOutlinedIcon fontSize="small" sx={{ mr: 0.5 }} />
              Kanban
            </ToggleButton>
          </ToggleButtonGroup>
          {hasPermission('task.create') && (
            <Button
              variant="contained"
              startIcon={<AddIcon />}
              onClick={() => {
                reset({
                  title: '',
                  description: '',
                  projectId: projects[0]?._id ?? '',
                  assigneeId: '',
                  priority: 'medium',
                  status: 'todo',
                  dueDate: '',
                });
                setFormOpen(true);
              }}
            >
              New Task
            </Button>
          )}
        </Stack>
      </Stack>

      <DataTableToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(0);
        }}
        searchPlaceholder="Search tasks by title or description..."
        hasActiveFilters={Boolean(
          projectFilter || assigneeFilter || statusFilter || priorityFilter || dueDateFrom || dueDateTo
        )}
        activeFilterCount={
          [
            projectFilter,
            assigneeFilter,
            statusFilter,
            priorityFilter,
            dueDateFrom,
            dueDateTo,
          ].filter(Boolean).length
        }
        onClearFiltersOnly={() => {
          setProjectFilter('');
          setAssigneeFilter('');
          setStatusFilter('');
          setPriorityFilter('');
          setDueDateFrom('');
          setDueDateTo('');
          setPage(0);
        }}
        onClearAll={() => {
          setSearch('');
          setProjectFilter('');
          setAssigneeFilter('');
          setStatusFilter('');
          setPriorityFilter('');
          setDueDateFrom('');
          setDueDateTo('');
          setPage(0);
        }}
      >
        <TextField
          select
          size="small"
          label="Project"
          value={projectFilter}
          onChange={(e) => {
            setProjectFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 175 }}
        >
          <MenuItem value="">All Projects</MenuItem>
          {projects.map((p) => (
            <MenuItem key={p._id} value={p._id}>
              {p.name}
            </MenuItem>
          ))}
        </TextField>
        <TextField
          select
          size="small"
          label="Assignee"
          value={assigneeFilter}
          onChange={(e) => {
            setAssigneeFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 165 }}
        >
          <MenuItem value="">All Assignees</MenuItem>
          {employees.map((emp) => (
            <MenuItem key={emp._id} value={emp._id}>
              {emp.firstName} {emp.lastName}
            </MenuItem>
          ))}
        </TextField>
        {viewMode === 'table' && (
          <TextField
            select
            size="small"
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: 145 }}
          >
            <MenuItem value="">All Statuses</MenuItem>
            {KANBAN_COLUMNS.map((c) => (
              <MenuItem key={c.status} value={c.status}>
                {c.label}
              </MenuItem>
            ))}
          </TextField>
        )}
        <TextField
          select
          size="small"
          label="Priority"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 140 }}
        >
          <MenuItem value="">All Priorities</MenuItem>
          <MenuItem value="low">Low</MenuItem>
          <MenuItem value="medium">Medium</MenuItem>
          <MenuItem value="high">High</MenuItem>
          <MenuItem value="urgent">Urgent</MenuItem>
        </TextField>
        <Box sx={{ width: 155 }}>
          <AppDatePicker
            label="Due From"
            value={dueDateFrom}
            onChange={(val) => {
              setDueDateFrom(val);
              setPage(0);
            }}
          />
        </Box>
        <Box sx={{ width: 155 }}>
          <AppDatePicker
            label="Due To"
            minDate={dueDateFrom || undefined}
            value={dueDateTo}
            onChange={(val) => {
              setDueDateTo(val);
              setPage(0);
            }}
          />
        </Box>
      </DataTableToolbar>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>

        {viewMode === 'table' ? (
          <DataTable
            columns={columns}
            rows={tasks}
            rowKey={(r) => r._id}
            loading={loading}
            totalItems={totalItems}
            page={page}
            rowsPerPage={rowsPerPage}
            onPageChange={setPage}
            onRowsPerPageChange={(next) => {
              setRowsPerPage(next);
              setPage(0);
            }}
            emptyTitle="No tasks found"
            emptyDescription="Create a task or adjust your filters."
          />
        ) : (
          <Box
            sx={{
              p: 2,
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: 'repeat(4, 1fr)' },
              gap: 2,
            }}
          >
            {KANBAN_COLUMNS.map((col) => {
              const colTasks = tasks.filter((t) => t.status === col.status);
              return (
                <Paper
                  key={col.status}
                  variant="outlined"
                  sx={{ p: 1.5, bgcolor: '#F8FAFC', borderRadius: 2, minHeight: 320 }}
                >
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{ mb: 1.5 }}
                  >
                    <Typography variant="subtitle2" fontWeight={700}>
                      {col.label}
                    </Typography>
                    <Chip label={colTasks.length} size="small" />
                  </Stack>
                  <Stack spacing={1.25}>
                    {colTasks.map((t) => (
                      <Paper
                        key={t._id}
                        variant="outlined"
                        sx={{
                          p: 1.5,
                          borderRadius: 1.5,
                          cursor: 'pointer',
                          '&:hover': { borderColor: 'primary.main' },
                        }}
                        onClick={() => openDetail(t._id)}
                      >
                        <Typography variant="body2" fontWeight={600} gutterBottom>
                          {t.title}
                        </Typography>
                        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography variant="caption" color="text.secondary">
                            {t.projectId?.code ?? 'PRJ'}
                          </Typography>
                          <StatusChip status={t.priority} />
                          {isTaskOverdue(t) && <StatusChip status="overdue" />}
                        </Stack>
                      </Paper>
                    ))}
                  </Stack>
                </Paper>
              );
            })}
          </Box>
        )}
      </Paper>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Task</DialogTitle>
        <Box component="form" onSubmit={handleSubmit(onCreateTask)} noValidate>
          <DialogContent dividers>
            <Stack spacing={2} sx={{ mt: 0.5 }}>
              <TextField
                label="Task Title"
                fullWidth
                required
                {...register('title')}
                error={Boolean(errors.title)}
                helperText={errors.title?.message}
              />
              <TextField
                label="Description"
                fullWidth
                multiline
                rows={2}
                {...register('description')}
                error={Boolean(errors.description)}
                helperText={errors.description?.message}
              />
              <Controller
                name="projectId"
                control={control}
                render={({ field }) => (
                  <TextField
                    select
                    label="Project"
                    fullWidth
                    required
                    value={field.value}
                    onChange={field.onChange}
                    error={Boolean(errors.projectId)}
                    helperText={errors.projectId?.message}
                  >
                    {projects.map((p) => (
                      <MenuItem key={p._id} value={p._id}>
                        {p.name} ({p.code})
                      </MenuItem>
                    ))}
                  </TextField>
                )}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="assigneeId"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Assignee"
                      fullWidth
                      value={field.value ?? ''}
                      onChange={field.onChange}
                    >
                      <MenuItem value="">Unassigned</MenuItem>
                      {employees.map((e) => (
                        <MenuItem key={e._id} value={e._id}>
                          {e.firstName} {e.lastName}
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
                <Controller
                  name="priority"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Priority"
                      fullWidth
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value as TaskPriority)}
                    >
                      <MenuItem value="low">Low</MenuItem>
                      <MenuItem value="medium">Medium</MenuItem>
                      <MenuItem value="high">High</MenuItem>
                      <MenuItem value="urgent">Urgent</MenuItem>
                    </TextField>
                  )}
                />
              </Stack>
              <Controller
                name="dueDate"
                control={control}
                render={({ field }) => (
                  <AppDatePicker
                    label="Due Date (optional)"
                    value={field.value}
                    onChange={field.onChange}
                    error={Boolean(errors.dueDate)}
                    helperText={errors.dueDate?.message}
                  />
                )}
              />
            </Stack>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setFormOpen(false)} disabled={isSubmitting}>
              Cancel
            </Button>
            <LoadingButton
              type="submit"
              variant="contained"
              loading={isSubmitting}
              loadingText="Creating..."
            >
              Create Task
            </LoadingButton>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog
        open={Boolean(detailTask)}
        onClose={() => setDetailTask(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>{detailTask?.title}</DialogTitle>
        <DialogContent dividers>
          {detailTask && (
            <Stack spacing={2}>
              <Typography variant="body2">
                {detailTask.description || 'No description provided.'}
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center">
                <StatusChip status={detailTask.priority} />
                <StatusChip status={detailTask.status} />
                {isTaskOverdue(detailTask) && <StatusChip status="overdue" />}
              </Stack>

              <Divider />
              <Typography variant="subtitle2">
                Comments ({detailTask.comments.length})
              </Typography>
              <List dense disablePadding>
                {detailTask.comments.map((c) => (
                  <ListItem key={c._id} divider disableGutters>
                    <ListItemText
                      primary={c.content}
                      secondary={`${c.authorId?.firstName ?? ''} ${c.authorId?.lastName ?? ''} · ${new Date(c.createdAt).toLocaleString()}`}
                    />
                  </ListItem>
                ))}
              </List>
              <Stack direction="row" spacing={1}>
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
                  onClick={handleAddComment}
                >
                  Post
                </LoadingButton>
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailTask(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
