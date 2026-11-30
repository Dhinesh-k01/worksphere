import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AxiosError } from 'axios';
import { Controller, useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { DataTable, DataTableColumn } from '../../components/common/DataTable';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { EmployeeItem, employeeService } from '../../services/employeeService';
import {
  ProjectItem,
  ProjectPriority,
  projectService,
  ProjectStatus,
} from '../../services/projectService';
import { projectFormSchema } from '../../validators/schemas';

type ProjectFormValues = z.infer<typeof projectFormSchema>;
const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const ProjectsPage = () => {
  const navigate = useNavigate();
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [managerFilter, setManagerFilter] = useState('');
  const [startDateFrom, setStartDateFrom] = useState('');
  const [startDateTo, setStartDateTo] = useState('');
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectItem | null>(null);
  const [detailProject, setDetailProject] = useState<ProjectItem | null>(null);

  const {
    register,
    control,
    watch,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema) as never,
    mode: 'onTouched',
    defaultValues: {
      name: '',
      code: '',
      description: '',
      managerId: '',
      teamLeaderId: '',
      memberIds: [],
      startDate: TODAY_ISO,
      endDate: '',
      budget: undefined,
      priority: 'medium',
      status: 'planning',
      progress: 0,
    },
  });

  const watchedStartDate = watch('startDate');

  const loadProjects = useCallback(async () => {
    setLoading(true);
    try {
      const res = await projectService.list({
        page: page + 1,
        limit: rowsPerPage,
        search: search || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
        managerId: managerFilter || undefined,
        startDateFrom: startDateFrom || undefined,
        startDateTo: startDateTo || undefined,
      });
      setProjects(res.items);
      setTotalItems(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [
    page,
    rowsPerPage,
    search,
    statusFilter,
    priorityFilter,
    managerFilter,
    startDateFrom,
    startDateTo,
    showError,
  ]);

  const loadEmployees = useCallback(async () => {
    if (!hasPermission('employee.read')) return;
    try {
      const res = await employeeService.list({ page: 1, limit: 100 });
      setEmployees(res.items);
    } catch {
      // ignore
    }
  }, [hasPermission]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useSocketEvent<{
    projectId: string;
    progress: number;
    completedTaskCount: number;
    totalTaskCount: number;
  }>('project:progress:updated', (p) => {
    setProjects((prev) =>
      prev.map((proj) =>
        proj._id === p.projectId
          ? {
              ...proj,
              progress: p.progress,
              completedTaskCount: p.completedTaskCount,
              totalTaskCount: p.totalTaskCount,
            }
          : proj
      )
    );
    setDetailProject((prev) =>
      prev && prev._id === p.projectId
        ? {
            ...prev,
            progress: p.progress,
            completedTaskCount: p.completedTaskCount,
            totalTaskCount: p.totalTaskCount,
          }
        : prev
    );
  });

  const openCreate = () => {
    setEditing(null);
    reset({
      name: '',
      code: '',
      description: '',
      managerId: '',
      teamLeaderId: '',
      memberIds: [],
      startDate: TODAY_ISO,
      endDate: '',
      budget: undefined,
      priority: 'medium',
      status: 'planning',
      progress: 0,
    });
    void loadEmployees();
    setFormOpen(true);
  };

  const openEdit = (p: ProjectItem) => {
    setEditing(p);
    reset({
      name: p.name,
      code: p.code,
      description: p.description ?? '',
      managerId: p.managerId?._id ?? '',
      teamLeaderId: p.teamLeaderId?._id ?? '',
      memberIds: p.memberIds.map((m) => m._id),
      startDate: p.startDate.slice(0, 10),
      endDate: p.endDate ? p.endDate.slice(0, 10) : '',
      budget: p.budget,
      priority: p.priority,
      status: p.status,
      progress: p.progress,
    });
    void loadEmployees();
    setFormOpen(true);
  };

  const onSave = async (values: ProjectFormValues) => {
    try {
      const numericBudget =
        typeof values.budget === 'number' && !Number.isNaN(values.budget)
          ? values.budget
          : undefined;
      if (editing) {
        await projectService.update(editing._id, {
          name: values.name.trim(),
          description: values.description?.trim(),
          managerId: values.managerId,
          teamLeaderId: values.teamLeaderId || null,
          memberIds: values.memberIds,
          startDate: values.startDate,
          endDate: values.endDate || null,
          budget: numericBudget,
          priority: values.priority,
          status: values.status,
          progress: values.progress,
        });
        showSuccess('Project updated successfully');
      } else {
        await projectService.create({
          name: values.name.trim(),
          code: values.code.trim().toUpperCase(),
          description: values.description?.trim(),
          managerId: values.managerId,
          teamLeaderId: values.teamLeaderId || null,
          memberIds: values.memberIds,
          startDate: values.startDate,
          endDate: values.endDate || null,
          budget: numericBudget,
          priority: values.priority,
          status: values.status,
          progress: values.progress,
        });
        showSuccess('Project created successfully');
      }
      setFormOpen(false);
      await loadProjects();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to save project');
    }
  };

  const columns: DataTableColumn<ProjectItem>[] = [
    {
      id: 'name',
      label: 'Project',
      render: (row) => (
        <Box>
          <Typography variant="body2" fontWeight={600}>
            {row.name}
          </Typography>
          <Typography variant="caption" color="text.secondary">
            {row.code} · Manager: {row.managerId?.firstName} {row.managerId?.lastName}
          </Typography>
        </Box>
      ),
    },
    {
      id: 'priority',
      label: 'Priority',
      render: (row) => <StatusChip status={row.priority} />,
    },
    {
      id: 'status',
      label: 'Status',
      render: (row) => <StatusChip status={row.status} />,
    },
    {
      id: 'progress',
      label: 'Progress',
      render: (row) => {
        const done = row.completedTaskCount ?? 0;
        const total = row.totalTaskCount ?? 0;
        const isDone = row.progress === 100 && total > 0;
        return (
          <Box sx={{ minWidth: 150 }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.25 }}>
              <Typography variant="caption" fontWeight={700} color={isDone ? 'success.main' : 'text.primary'}>
                {row.progress}%
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {total > 0 ? `${done}/${total} tasks` : 'No tasks'}
              </Typography>
            </Stack>
            <LinearProgress
              variant="determinate"
              value={row.progress}
              color={isDone ? 'success' : 'primary'}
              sx={{ height: 6, borderRadius: 3 }}
            />
          </Box>
        );
      },
    },
    {
      id: 'actions',
      label: 'Actions',
      align: 'right',
      render: (row) => (
        <Stack direction="row" spacing={1} justifyContent="flex-end">
          <Button
            size="small"
            startIcon={<VisibilityOutlinedIcon fontSize="small" />}
            onClick={() => setDetailProject(row)}
          >
            View
          </Button>
          {hasPermission('project.update') && (
            <Button
              size="small"
              startIcon={<EditOutlinedIcon fontSize="small" />}
              onClick={() => openEdit(row)}
            >
              Edit
            </Button>
          )}
        </Stack>
      ),
    },
  ];

  return (
    <Box sx={{ maxWidth: 1200 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Projects
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Plan, assign teams, and track enterprise project delivery.
          </Typography>
        </Box>
        {hasPermission('project.create') && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            New Project
          </Button>
        )}
      </Stack>

      <DataTableToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(0);
        }}
        searchPlaceholder="Search by project name or code..."
        hasActiveFilters={Boolean(
          statusFilter || priorityFilter || managerFilter || startDateFrom || startDateTo
        )}
        activeFilterCount={
          [statusFilter, priorityFilter, managerFilter, startDateFrom, startDateTo].filter(
            Boolean
          ).length
        }
        onClearFiltersOnly={() => {
          setStatusFilter('');
          setPriorityFilter('');
          setManagerFilter('');
          setStartDateFrom('');
          setStartDateTo('');
          setPage(0);
        }}
        onClearAll={() => {
          setSearch('');
          setStatusFilter('');
          setPriorityFilter('');
          setManagerFilter('');
          setStartDateFrom('');
          setStartDateTo('');
          setPage(0);
        }}
      >
        <TextField
          select
          size="small"
          label="Status"
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 150 }}
        >
          <MenuItem value="">All Statuses</MenuItem>
          <MenuItem value="planning">Planning</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="on_hold">On Hold</MenuItem>
          <MenuItem value="completed">Completed</MenuItem>
          <MenuItem value="cancelled">Cancelled</MenuItem>
        </TextField>
        <TextField
          select
          size="small"
          label="Priority"
          value={priorityFilter}
          onChange={(e) => {
            setPriorityFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 145 }}
        >
          <MenuItem value="">All Priorities</MenuItem>
          <MenuItem value="low">Low</MenuItem>
          <MenuItem value="medium">Medium</MenuItem>
          <MenuItem value="high">High</MenuItem>
          <MenuItem value="critical">Critical</MenuItem>
        </TextField>
        <TextField
          select
          size="small"
          label="Manager"
          value={managerFilter}
          onChange={(e) => {
            setManagerFilter(e.target.value);
            setPage(0);
          }}
          sx={{ minWidth: 170 }}
        >
          <MenuItem value="">All Managers</MenuItem>
          {employees.map((emp) => (
            <MenuItem key={emp._id} value={emp._id}>
              {emp.firstName} {emp.lastName}
            </MenuItem>
          ))}
        </TextField>
        <Box sx={{ width: 155 }}>
          <AppDatePicker
            label="Start From"
            value={startDateFrom}
            onChange={(val) => {
              setStartDateFrom(val);
              setPage(0);
            }}
          />
        </Box>
        <Box sx={{ width: 155 }}>
          <AppDatePicker
            label="Start To"
            minDate={startDateFrom || undefined}
            value={startDateTo}
            onChange={(val) => {
              setStartDateTo(val);
              setPage(0);
            }}
          />
        </Box>
      </DataTableToolbar>

      <Paper variant="outlined" sx={{ borderRadius: 2.5 }}>

        <DataTable
          columns={columns}
          rows={projects}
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
          emptyTitle="No projects found"
          emptyDescription="Create a project to start tracking deliverables and tasks."
        />
      </Paper>

      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{editing ? 'Edit Project' : 'Create Project'}</DialogTitle>
        <Box component="form" onSubmit={handleSubmit(onSave)} noValidate>
          <DialogContent dividers>
            <Stack spacing={2.25} sx={{ mt: 0.5 }}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <TextField
                  label="Project Name"
                  fullWidth
                  required
                  {...register('name')}
                  error={Boolean(errors.name)}
                  helperText={errors.name?.message}
                />
                <TextField
                  label="Project Code"
                  fullWidth
                  required
                  disabled={Boolean(editing)}
                  placeholder="PRJ-001"
                  {...register('code')}
                  error={Boolean(errors.code)}
                  helperText={errors.code?.message}
                />
              </Stack>
              <TextField
                label="Description"
                fullWidth
                multiline
                rows={2}
                {...register('description')}
                error={Boolean(errors.description)}
                helperText={errors.description?.message}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="managerId"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Project Manager"
                      fullWidth
                      required
                      value={field.value}
                      onChange={field.onChange}
                      error={Boolean(errors.managerId)}
                      helperText={errors.managerId?.message}
                    >
                      {employees.map((e) => (
                        <MenuItem key={e._id} value={e._id}>
                          {e.firstName} {e.lastName} ({e.employeeCode})
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
                <Controller
                  name="teamLeaderId"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Team Leader"
                      fullWidth
                      value={field.value ?? ''}
                      onChange={field.onChange}
                      helperText="Receives team EOD reports and can verify task completion"
                    >
                      <MenuItem value="">None</MenuItem>
                      {employees.map((e) => (
                        <MenuItem key={e._id} value={e._id}>
                          {e.firstName} {e.lastName} ({e.employeeCode})
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Box sx={{ width: '100%' }}>
                  <Typography variant="caption" color="text.secondary">
                    Team Members
                  </Typography>
                  <Controller
                    name="memberIds"
                    control={control}
                    render={({ field }) => (
                      <Select
                        multiple
                        size="small"
                        fullWidth
                        value={field.value ?? []}
                        onChange={(e) =>
                          field.onChange(
                            typeof e.target.value === 'string'
                              ? e.target.value.split(',')
                              : e.target.value
                          )
                        }
                      >
                        {employees.map((e) => (
                          <MenuItem key={e._id} value={e._id}>
                            {e.firstName} {e.lastName} ({e.employeeCode})
                          </MenuItem>
                        ))}
                      </Select>
                    )}
                  />
                </Box>
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="startDate"
                  control={control}
                  render={({ field }) => (
                    <AppDatePicker
                      label="Start Date"
                      required
                      value={field.value}
                      onChange={field.onChange}
                      error={Boolean(errors.startDate)}
                      helperText={errors.startDate?.message}
                    />
                  )}
                />
                <Controller
                  name="endDate"
                  control={control}
                  render={({ field }) => (
                    <AppDatePicker
                      label="End Date (optional)"
                      minDate={watchedStartDate}
                      value={field.value}
                      onChange={field.onChange}
                      error={Boolean(errors.endDate)}
                      helperText={errors.endDate?.message}
                    />
                  )}
                />
                <TextField
                  label="Budget (optional)"
                  type="number"
                  fullWidth
                  {...register('budget', { valueAsNumber: true })}
                  error={Boolean(errors.budget)}
                  helperText={errors.budget?.message}
                />
              </Stack>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="priority"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Priority"
                      fullWidth
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value as ProjectPriority)}
                    >
                      <MenuItem value="low">Low</MenuItem>
                      <MenuItem value="medium">Medium</MenuItem>
                      <MenuItem value="high">High</MenuItem>
                      <MenuItem value="critical">Critical</MenuItem>
                    </TextField>
                  )}
                />
                <Controller
                  name="status"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Status"
                      fullWidth
                      value={field.value}
                      onChange={(e) => field.onChange(e.target.value as ProjectStatus)}
                    >
                      <MenuItem value="planning">Planning</MenuItem>
                      <MenuItem value="active">Active</MenuItem>
                      <MenuItem value="on_hold">On Hold</MenuItem>
                      <MenuItem value="completed">Completed</MenuItem>
                      <MenuItem value="cancelled">Cancelled</MenuItem>
                    </TextField>
                  )}
                />
              </Stack>
              <Alert severity="info">
                Project progress is automatically calculated from completed tasks ({editing ? `${editing.progress}%` : '0%'}).
              </Alert>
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
              loadingText="Saving..."
            >
              Save Project
            </LoadingButton>
          </DialogActions>
        </Box>
      </Dialog>

      <Dialog
        open={Boolean(detailProject)}
        onClose={() => setDetailProject(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          {detailProject?.name} ({detailProject?.code})
        </DialogTitle>
        <DialogContent dividers>
          {detailProject && (
            <Stack spacing={1.5}>
              <Typography variant="body2">
                {detailProject.description || 'No description provided.'}
              </Typography>
              <Typography variant="body2">
                <strong>Manager:</strong> {detailProject.managerId?.firstName}{' '}
                {detailProject.managerId?.lastName}
              </Typography>
              <Typography variant="body2">
                <strong>Team Leader:</strong>{' '}
                {detailProject.teamLeaderId
                  ? `${detailProject.teamLeaderId.firstName} ${detailProject.teamLeaderId.lastName}`
                  : 'Not assigned'}
              </Typography>
              <Box>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 0.5 }}>
                  <Typography variant="body2">
                    <strong>Project Progress:</strong> {detailProject.progress}%
                  </Typography>
                  {detailProject.progress === 100 && (detailProject.totalTaskCount ?? 0) > 0 && (
                    <Chip size="small" color="success" label="100% Completed" />
                  )}
                </Stack>
                <LinearProgress
                  variant="determinate"
                  value={detailProject.progress}
                  color={detailProject.progress === 100 && (detailProject.totalTaskCount ?? 0) > 0 ? 'success' : 'primary'}
                  sx={{ height: 8, borderRadius: 4, mb: 0.5 }}
                />
                <Typography variant="caption" color="text.secondary">
                  {detailProject.completedTaskCount ?? 0} of {detailProject.totalTaskCount ?? 0} tasks completed
                  {(detailProject.totalTaskCount ?? 0) > 0
                    ? ` · ${Math.max(0, (detailProject.totalTaskCount ?? 0) - (detailProject.completedTaskCount ?? 0))} remaining`
                    : ''}
                </Typography>
              </Box>
              <Typography variant="body2">
                <strong>Team Members ({detailProject.memberIds.length}):</strong>
              </Typography>
              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                {detailProject.memberIds.map((m) => (
                  <Chip
                    key={m._id}
                    label={`${m.firstName} ${m.lastName}`}
                    size="small"
                    variant="outlined"
                  />
                ))}
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          {detailProject && hasPermission('chat.project') && (
            <Button onClick={() => navigate(`/chat?projectId=${detailProject._id}`)}>
              Open Project Chat
            </Button>
          )}
          <Button onClick={() => setDetailProject(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
