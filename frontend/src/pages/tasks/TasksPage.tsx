import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  ListItemText,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import TableRowsOutlinedIcon from '@mui/icons-material/TableRowsOutlined';
import ViewKanbanOutlinedIcon from '@mui/icons-material/ViewKanbanOutlined';
import { AxiosError } from 'axios';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { isTaskOverdue, KANBAN_COLUMNS, KanbanBoard } from '../../components/tasks/KanbanBoard';
import { TaskChatButton } from '../../components/tasks/TaskChatButton';
import { useAuth } from '../../context/AuthContext';
import { usePermission } from '../../hooks/usePermission';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { useCanMoveTask, useTaskTransition } from '../../hooks/useTaskTransition';
import { EmployeeItem, employeeService } from '../../services/employeeService';
import { ProjectItem, projectService } from '../../services/projectService';
import { joinRoom, leaveRoom } from '../../services/socket';
import { TaskItem, TaskPriority, taskService, TaskStatus } from '../../services/taskService';
import { taskFormSchema } from '../../validators/schemas';

type TaskFormValues = z.infer<typeof taskFormSchema>;


export const TasksPage = () => {
  const { user } = useAuth();
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();

  const [viewMode, setViewMode] = useState<'table' | 'kanban'>('table');
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [projectFilter, setProjectFilter] = useState(() => searchParams.get('projectId') ?? '');
  const [assigneeFilter, setAssigneeFilter] = useState(() => searchParams.get('assigneeId') ?? '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? '');
  const [overdueFilter, setOverdueFilter] = useState(() => searchParams.get('overdue') === 'true');
  const [priorityFilter, setPriorityFilter] = useState(() => searchParams.get('priority') ?? '');
  const [dueDateFrom, setDueDateFrom] = useState(() => searchParams.get('dueDateFrom') ?? '');
  const [dueDateTo, setDueDateTo] = useState(() => searchParams.get('dueDateTo') ?? '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    if (projectFilter) next.set('projectId', projectFilter);
    if (assigneeFilter) next.set('assigneeId', assigneeFilter);
    if (statusFilter) next.set('status', statusFilter);
    if (overdueFilter) next.set('overdue', 'true');
    if (priorityFilter) next.set('priority', priorityFilter);
    if (dueDateFrom) next.set('dueDateFrom', dueDateFrom);
    if (dueDateTo) next.set('dueDateTo', dueDateTo);
    setSearchParams(next, { replace: true });
  }, [
    search,
    projectFilter,
    assigneeFilter,
    statusFilter,
    overdueFilter,
    priorityFilter,
    dueDateFrom,
    dueDateTo,
    setSearchParams,
  ]);

  const [formOpen, setFormOpen] = useState(false);
  const navigate = useNavigate();
  const canMoveTask = useCanMoveTask();

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskFormSchema),
    mode: 'onTouched',
    defaultValues: {
      title: '',
      description: '',
      projectId: '',
      reporterId: '',
      assigneeIds: [],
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
        overdue: overdueFilter ? 'true' : undefined,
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
    overdueFilter,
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
      const [primaryAssignee, ...extraCollaborators] = values.assigneeIds ?? [];
      await taskService.create({
        title: values.title.trim(),
        description: values.description?.trim(),
        projectId: values.projectId,
        reporterId: values.reporterId || undefined,
        assigneeId: primaryAssignee || null,
        collaboratorIds: extraCollaborators,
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

  const { requestMove, savingTaskId, dialog: statusDialog } = useTaskTransition(async () => {
    // Re-fetch so the board reflects the server-confirmed state.
    await loadTasks();
  });

  const openDetail = (id: string) => navigate(`/tasks/${id}`);

  // Real-time: join the (server-authorized) rooms of visible projects.
  const projectIdsKey = Array.from(
    new Set(tasks.map((t) => t.projectId?._id).filter(Boolean) as string[])
  )
    .sort()
    .join(',');
  useEffect(() => {
    const ids = projectIdsKey ? projectIdsKey.split(',') : [];
    ids.forEach((id) => void joinRoom('project:join', id));
    return () => ids.forEach((id) => leaveRoom('project:leave', id));
  }, [projectIdsKey]);

  useSocketEvent<TaskItem>('task:updated', (updated) => {
    setTasks((prev) => prev.map((t) => (t._id === updated._id ? { ...t, ...updated } : t)));
  });
  useSocketEvent('task:created', () => {
    void loadTasks();
  });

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
      label: 'Assigned To',
      render: (row) => {
        const people = [
          row.assigneeId ? `${row.assigneeId.firstName} ${row.assigneeId.lastName}` : null,
          ...(row.collaboratorIds ?? []).map((c) => `${c.firstName} ${c.lastName}`),
        ].filter(Boolean) as string[];
        if (people.length === 0) return 'Unassigned';
        if (people.length === 1) return people[0];
        return (
          <Tooltip title={people.join(', ')}>
            <Typography variant="body2" noWrap>
              {people[0]} <Chip size="small" label={`+${people.length - 1}`} sx={{ height: 18, fontSize: 11, ml: 0.5 }} />
            </Typography>
          </Tooltip>
        );
      },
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
        canMoveTask(row) ? (
          <TextField
            select
            size="small"
            value={row.status}
            disabled={savingTaskId === row._id}
            onChange={(e) => requestMove(row, e.target.value as TaskStatus)}
            inputProps={{ 'aria-label': `Change status of ${row.title}` }}
          >
            {KANBAN_COLUMNS.map((c) => (
              <MenuItem key={c.status} value={c.status}>
                {c.label}
              </MenuItem>
            ))}
          </TextField>
        ) : (
          <Tooltip title="Read-only: only the task assigner, project manager, or team leader can change status">
            <span>
              <StatusChip status={row.status} />
            </span>
          </Tooltip>
        ),
    },
    {
      id: 'reason',
      label: 'Reason',
      render: (row) =>
        row.lastStatusReason ? (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{
              whiteSpace: 'normal',
              overflowWrap: 'anywhere',
              wordBreak: 'normal',
              minWidth: 180,
              maxWidth: 320,
              lineHeight: 1.45,
            }}
          >
            {row.lastStatusReason}
          </Typography>
        ) : (
          <Typography variant="body2" color="text.disabled">
            —
          </Typography>
        ),
    },
    {
      id: 'chat',
      label: 'Chat',
      align: 'center',
      render: (row) => (
        <TaskChatButton
          projectId={row.projectId?._id}
          projectName={row.projectId?.name}
        />
      ),
    },
  ];

  return (
    <Box sx={{ width: '100%' }}>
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
                const selfEmp = employees.find((e) => e.email === user?.email);
                reset({
                  title: '',
                  description: '',
                  projectId: projects[0]?._id ?? '',
                  reporterId: selfEmp?._id ?? '',
                  assigneeIds: [],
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
        layout="grid"
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(0);
        }}
        searchPlaceholder="Search tasks by title or description..."
        hasActiveFilters={Boolean(
          projectFilter || assigneeFilter || statusFilter || overdueFilter || priorityFilter || dueDateFrom || dueDateTo
        )}
        activeFilterCount={
          [
            projectFilter,
            assigneeFilter,
            statusFilter,
            overdueFilter ? 'overdue' : '',
            priorityFilter,
            dueDateFrom,
            dueDateTo,
          ].filter(Boolean).length
        }
        onClearFiltersOnly={() => {
          setProjectFilter('');
          setAssigneeFilter('');
          setStatusFilter('');
          setOverdueFilter(false);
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
          setOverdueFilter(false);
          setPriorityFilter('');
          setDueDateFrom('');
          setDueDateTo('');
          setPage(0);
        }}
      >
        <TextField
          select
          size="small"
          fullWidth
          label="Project"
          value={projectFilter}
          onChange={(e) => {
            setProjectFilter(e.target.value);
            setPage(0);
          }}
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
          fullWidth
          label="Assignee"
          value={assigneeFilter}
          onChange={(e) => {
            setAssigneeFilter(e.target.value);
            setPage(0);
          }}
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
            fullWidth
            label="Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(0);
            }}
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
          fullWidth
          label="Priority"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(0);
          }}
        >
          <MenuItem value="">All Priorities</MenuItem>
          <MenuItem value="low">Low</MenuItem>
          <MenuItem value="medium">Medium</MenuItem>
          <MenuItem value="high">High</MenuItem>
          <MenuItem value="urgent">Urgent</MenuItem>
        </TextField>
        <AppDatePicker
          label="Due From"
          size="small"
          value={dueDateFrom}
          onChange={(val) => {
            setDueDateFrom(val);
            setPage(0);
          }}
        />
        <AppDatePicker
          label="Due To"
          size="small"
          minDate={dueDateFrom || undefined}
          value={dueDateTo}
          onChange={(val) => {
            setDueDateTo(val);
            setPage(0);
          }}
        />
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
          <Box sx={{ position: 'relative' }}>
            {loading && tasks.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ p: 3 }}>
                Loading board…
              </Typography>
            ) : (
              <KanbanBoard
                tasks={tasks}
                canMove={canMoveTask}
                savingTaskId={savingTaskId}
                onRequestMove={requestMove}
                onOpenTask={(t) => openDetail(t._id)}
              />
            )}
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
                  name="reporterId"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Assigned By"
                      fullWidth
                      value={field.value ?? ''}
                      onChange={(e) => {
                        const nextReporter = e.target.value;
                        field.onChange(nextReporter);
                        if (nextReporter) {
                          const currentAssignees = getValues('assigneeIds') ?? [];
                          if (currentAssignees.includes(nextReporter)) {
                            setValue(
                              'assigneeIds',
                              currentAssignees.filter((id) => id !== nextReporter)
                            );
                          }
                        }
                      }}
                    >
                      <MenuItem value="">Current User</MenuItem>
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
                name="assigneeIds"
                control={control}
                render={({ field }) => (
                  <Box>
                    <Typography variant="caption" color="text.secondary" sx={{ mb: 0.5, display: 'block' }}>
                      Assigned To (select one or multiple employees)
                    </Typography>
                    <Select
                      multiple
                      fullWidth
                      size="small"
                      displayEmpty
                      value={field.value ?? []}
                      onChange={(e) => {
                        const val = e.target.value;
                        field.onChange(typeof val === 'string' ? val.split(',') : val);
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
                        .filter((e) => e._id !== watch('reporterId'))
                        .map((e) => (
                        <MenuItem key={e._id} value={e._id}>
                          <Checkbox size="small" checked={(field.value ?? []).includes(e._id)} />
                          <ListItemText
                            primary={`${e.firstName} ${e.lastName}`}
                            secondary={e.designation || e.employeeCode}
                          />
                        </MenuItem>
                      ))}
                    </Select>
                  </Box>
                )}
              />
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

      {statusDialog}
    </Box>
  );
};
