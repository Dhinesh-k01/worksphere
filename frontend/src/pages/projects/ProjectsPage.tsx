import { useCallback, useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Select,
  Stack,
  Tab,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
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
import { usePermission } from '../../hooks/usePermission';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { ClientItem, clientService } from '../../services/clientService';
import { EmployeeItem, employeeService } from '../../services/employeeService';
import {
  ProjectAnalyticsSummary,
  ProjectItem,
  ProjectMilestoneItem,
  ProjectPriority,
  projectService,
  ProjectStatus,
} from '../../services/projectService';
import { projectFormSchema } from '../../validators/schemas';

type ProjectFormValues = z.infer<typeof projectFormSchema>;
const TODAY_ISO = new Date().toISOString().slice(0, 10);

export const ProjectsPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { hasPermission } = usePermission();
  const { showSuccess, showError } = useToast();

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [totalItems, setTotalItems] = useState(0);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? '');
  const [delayedFilter, setDelayedFilter] = useState(() => searchParams.get('delayed') === 'true');
  const [priorityFilter, setPriorityFilter] = useState(() => searchParams.get('priority') ?? '');
  const [managerFilter, setManagerFilter] = useState(() => searchParams.get('managerId') ?? '');
  const [clientFilter, setClientFilter] = useState(() => searchParams.get('clientId') ?? '');
  const [startDateFrom, setStartDateFrom] = useState(() => searchParams.get('startDateFrom') ?? '');
  const [startDateTo, setStartDateTo] = useState(() => searchParams.get('startDateTo') ?? '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    if (statusFilter) next.set('status', statusFilter);
    if (delayedFilter) next.set('delayed', 'true');
    if (priorityFilter) next.set('priority', priorityFilter);
    if (managerFilter) next.set('managerId', managerFilter);
    if (clientFilter) next.set('clientId', clientFilter);
    if (startDateFrom) next.set('startDateFrom', startDateFrom);
    if (startDateTo) next.set('startDateTo', startDateTo);
    setSearchParams(next, { replace: true });
  }, [
    search,
    statusFilter,
    delayedFilter,
    priorityFilter,
    managerFilter,
    clientFilter,
    startDateFrom,
    startDateTo,
    setSearchParams,
  ]);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectItem | null>(null);
  const [detailProject, setDetailProject] = useState<ProjectItem | null>(null);
  const [detailTab, setDetailTab] = useState(0);
  const [milestones, setMilestones] = useState<ProjectMilestoneItem[]>([]);
  const [analytics, setAnalytics] = useState<ProjectAnalyticsSummary | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDueDate, setMilestoneDueDate] = useState(TODAY_ISO);
  const [addingMilestone, setAddingMilestone] = useState(false);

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
      clientId: '',
      managerId: '',
      teamLeaderId: '',
      memberIds: [],
      startDate: TODAY_ISO,
      endDate: '',
      budget: undefined,
      estimatedHours: undefined,
      technologyCategory: '',
      repositoryUrl: '',
      excludeCancelledInProgress: true,
      autoCompleteOn100: false,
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
        status: delayedFilter ? undefined : statusFilter || undefined,
        delayed: delayedFilter ? 'true' : undefined,
        priority: priorityFilter || undefined,
        managerId: managerFilter || undefined,
        clientId: clientFilter || undefined,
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
    delayedFilter,
    priorityFilter,
    managerFilter,
    clientFilter,
    startDateFrom,
    startDateTo,
    showError,
  ]);

  const loadClients = useCallback(async () => {
    if (!hasPermission('client.read')) return;
    try {
      const res = await clientService.list({ page: 1, limit: 100 });
      setClients(res.items);
    } catch {
      // ignore
    }
  }, [hasPermission]);

  useEffect(() => {
    void loadClients();
  }, [loadClients]);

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
      clientId: '',
      managerId: '',
      teamLeaderId: '',
      memberIds: [],
      startDate: TODAY_ISO,
      endDate: '',
      budget: undefined,
      estimatedHours: undefined,
      technologyCategory: '',
      repositoryUrl: '',
      excludeCancelledInProgress: true,
      autoCompleteOn100: false,
      priority: 'medium',
      status: 'planning',
      progress: 0,
    });
    void loadEmployees();
    void loadClients();
    setFormOpen(true);
  };

  const openEdit = (p: ProjectItem) => {
    setEditing(p);
    reset({
      name: p.name,
      code: p.code,
      description: p.description ?? '',
      clientId: p.clientId?._id ?? '',
      managerId: p.managerId?._id ?? '',
      teamLeaderId: p.teamLeaderId?._id ?? '',
      memberIds: p.memberIds.map((m) => m._id),
      startDate: p.startDate.slice(0, 10),
      endDate: p.endDate ? p.endDate.slice(0, 10) : '',
      budget: p.budget,
      estimatedHours: p.estimatedHours,
      technologyCategory: p.technologyCategory ?? '',
      repositoryUrl: p.repositoryUrl ?? '',
      excludeCancelledInProgress: p.excludeCancelledInProgress ?? true,
      autoCompleteOn100: p.autoCompleteOn100 ?? false,
      priority: p.priority,
      status: p.status,
      progress: p.progress,
    });
    void loadEmployees();
    void loadClients();
    setFormOpen(true);
  };

  const openDetails = async (p: ProjectItem) => {
    setDetailProject(p);
    setDetailTab(0);
    setMilestones([]);
    setAnalytics(null);
    setLoadingDetails(true);
    try {
      const [mList, aSummary] = await Promise.all([
        projectService.listMilestones(p._id),
        projectService.getAnalytics(p._id),
      ]);
      setMilestones(mList);
      setAnalytics(aSummary);
    } catch {
      // ignore non-fatal extras failure
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleAddMilestone = async () => {
    if (!detailProject || milestoneTitle.trim().length < 2) return;
    setAddingMilestone(true);
    try {
      await projectService.createMilestone(detailProject._id, {
        title: milestoneTitle.trim(),
        dueDate: milestoneDueDate || TODAY_ISO,
      });
      setMilestoneTitle('');
      const [mList, aSummary] = await Promise.all([
        projectService.listMilestones(detailProject._id),
        projectService.getAnalytics(detailProject._id),
      ]);
      setMilestones(mList);
      setAnalytics(aSummary);
      showSuccess('Milestone added');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to add milestone');
    } finally {
      setAddingMilestone(false);
    }
  };

  const handleCompleteMilestone = async (m: ProjectMilestoneItem) => {
    if (!detailProject) return;
    const nextStatus = m.status === 'completed' ? 'pending' : 'completed';
    try {
      await projectService.updateMilestone(detailProject._id, m._id, { status: nextStatus });
      const [mList, aSummary] = await Promise.all([
        projectService.listMilestones(detailProject._id),
        projectService.getAnalytics(detailProject._id),
      ]);
      setMilestones(mList);
      setAnalytics(aSummary);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to update milestone');
    }
  };

  const handleDeleteMilestone = async (mId: string) => {
    if (!detailProject) return;
    try {
      await projectService.deleteMilestone(detailProject._id, mId);
      const [mList, aSummary] = await Promise.all([
        projectService.listMilestones(detailProject._id),
        projectService.getAnalytics(detailProject._id),
      ]);
      setMilestones(mList);
      setAnalytics(aSummary);
      showSuccess('Milestone deleted');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to delete milestone');
    }
  };

  const onSave = async (values: ProjectFormValues) => {
    try {
      const numericBudget =
        typeof values.budget === 'number' && !Number.isNaN(values.budget)
          ? values.budget
          : undefined;
      const numericEstHours =
        typeof values.estimatedHours === 'number' && !Number.isNaN(values.estimatedHours)
          ? values.estimatedHours
          : undefined;
      if (editing) {
        await projectService.update(editing._id, {
          name: values.name.trim(),
          description: values.description?.trim(),
          clientId: values.clientId || null,
          managerId: values.managerId,
          teamLeaderId: values.teamLeaderId || null,
          memberIds: values.memberIds,
          startDate: values.startDate,
          endDate: values.endDate || null,
          budget: numericBudget,
          estimatedHours: numericEstHours,
          technologyCategory: values.technologyCategory?.trim() || '',
          repositoryUrl: values.repositoryUrl?.trim() || '',
          excludeCancelledInProgress: values.excludeCancelledInProgress,
          autoCompleteOn100: values.autoCompleteOn100,
          priority: values.priority,
          status: values.status,
        });
        showSuccess('Project updated successfully');
      } else {
        await projectService.create({
          name: values.name.trim(),
          code: values.code.trim().toUpperCase(),
          description: values.description?.trim(),
          clientId: values.clientId || null,
          managerId: values.managerId,
          teamLeaderId: values.teamLeaderId || null,
          memberIds: values.memberIds,
          startDate: values.startDate,
          endDate: values.endDate || null,
          budget: numericBudget,
          estimatedHours: numericEstHours,
          technologyCategory: values.technologyCategory?.trim() || '',
          repositoryUrl: values.repositoryUrl?.trim() || '',
          excludeCancelledInProgress: values.excludeCancelledInProgress,
          autoCompleteOn100: values.autoCompleteOn100,
          priority: values.priority,
          status: values.status,
          progress: 0,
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
            {row.code}
            {row.clientId ? ` · ${row.clientId.companyName}` : ''}
            {` · Manager: ${row.managerId?.firstName} ${row.managerId?.lastName}`}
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
        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
          <Tooltip title="View Details">
            <IconButton size="small" onClick={() => void openDetails(row)}>
              <VisibilityOutlinedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
          {hasPermission('project.update') && (
            <Tooltip title="Edit Project">
              <IconButton size="small" onClick={() => openEdit(row)}>
                <EditOutlinedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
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
          statusFilter || delayedFilter || priorityFilter || managerFilter || clientFilter || startDateFrom || startDateTo
        )}
        activeFilterCount={
          [statusFilter, delayedFilter ? 'delayed' : '', priorityFilter, managerFilter, clientFilter, startDateFrom, startDateTo].filter(
            Boolean
          ).length
        }
        onClearFiltersOnly={() => {
          setStatusFilter('');
          setDelayedFilter(false);
          setPriorityFilter('');
          setManagerFilter('');
          setClientFilter('');
          setStartDateFrom('');
          setStartDateTo('');
          setPage(0);
        }}
        onClearAll={() => {
          setSearch('');
          setStatusFilter('');
          setDelayedFilter(false);
          setPriorityFilter('');
          setManagerFilter('');
          setClientFilter('');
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
          <MenuItem value="not_started">Not Started</MenuItem>
          <MenuItem value="active">Active</MenuItem>
          <MenuItem value="on_hold">On Hold</MenuItem>
          <MenuItem value="completed">Completed</MenuItem>
          <MenuItem value="cancelled">Cancelled</MenuItem>
        </TextField>
        {clients.length > 0 && (
          <TextField
            select
            size="small"
            label="Client"
            value={clientFilter}
            onChange={(e) => {
              setClientFilter(e.target.value);
              setPage(0);
            }}
            sx={{ minWidth: 170 }}
          >
            <MenuItem value="">All Clients</MenuItem>
            {clients.map((c) => (
              <MenuItem key={c._id} value={c._id}>
                {c.companyName} ({c.clientId})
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
                  name="clientId"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      select
                      label="Client (optional)"
                      fullWidth
                      value={field.value ?? ''}
                      onChange={field.onChange}
                    >
                      <MenuItem value="">Internal / No Client</MenuItem>
                      {clients.map((c) => (
                        <MenuItem key={c._id} value={c._id}>
                          {c.companyName} ({c.clientId})
                        </MenuItem>
                      ))}
                    </TextField>
                  )}
                />
                <TextField
                  label="Technology / Category"
                  placeholder="e.g. Web Platform, Mobile, Data"
                  fullWidth
                  {...register('technologyCategory')}
                />
              </Stack>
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
                      <MenuItem value="not_started">Not Started</MenuItem>
                      <MenuItem value="active">Active</MenuItem>
                      <MenuItem value="on_hold">On Hold</MenuItem>
                      <MenuItem value="completed">Completed</MenuItem>
                      <MenuItem value="cancelled">Cancelled</MenuItem>
                    </TextField>
                  )}
                />
                <TextField
                  label="Estimated Hours (optional)"
                  type="number"
                  fullWidth
                  {...register('estimatedHours', { valueAsNumber: true })}
                  error={Boolean(errors.estimatedHours)}
                  helperText={errors.estimatedHours?.message}
                />
              </Stack>
              <TextField
                label="Repository URL (optional)"
                placeholder="https://github.com/org/repo"
                fullWidth
                {...register('repositoryUrl')}
                error={Boolean(errors.repositoryUrl)}
                helperText={errors.repositoryUrl?.message}
              />
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                <Controller
                  name="excludeCancelledInProgress"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={Boolean(field.value)}
                          onChange={(e) => field.onChange(e.target.checked)}
                        />
                      }
                      label="Exclude cancelled tasks from progress"
                    />
                  )}
                />
                <Controller
                  name="autoCompleteOn100"
                  control={control}
                  render={({ field }) => (
                    <FormControlLabel
                      control={
                        <Checkbox
                          checked={Boolean(field.value)}
                          onChange={(e) => field.onChange(e.target.checked)}
                        />
                      }
                      label="Auto-close project at 100% progress"
                    />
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
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          <Stack direction="row" justifyContent="space-between" alignItems="center">
            <Box>
              <Typography variant="h6" fontWeight={700}>
                {detailProject?.name} ({detailProject?.code})
              </Typography>
              {detailProject?.clientId && (
                <Typography variant="caption" color="text.secondary">
                  Client: {detailProject.clientId.companyName} ({detailProject.clientId.clientId})
                </Typography>
              )}
            </Box>
            {detailProject && <StatusChip status={detailProject.status} />}
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          {loadingDetails && <LinearProgress sx={{ mb: 2 }} />}
          {detailProject && (
            <>
              <Tabs value={detailTab} onChange={(_e, v) => setDetailTab(v)} sx={{ mb: 2 }}>
                <Tab label="Overview" />
                <Tab label={`Milestones (${milestones.length})`} />
                <Tab label="Analytics" />
              </Tabs>

              {detailTab === 0 && (
                <Stack spacing={1.5}>
                  <Typography variant="body2">
                    {detailProject.description || 'No description provided.'}
                  </Typography>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={3}>
                    <Box flex={1}>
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
                      {detailProject.technologyCategory && (
                        <Typography variant="body2">
                          <strong>Category:</strong> {detailProject.technologyCategory}
                        </Typography>
                      )}
                    </Box>
                    <Box flex={1}>
                      <Typography variant="body2">
                        <strong>Start Date:</strong> {detailProject.startDate.slice(0, 10)}
                      </Typography>
                      <Typography variant="body2">
                        <strong>Expected End:</strong>{' '}
                        {detailProject.endDate ? detailProject.endDate.slice(0, 10) : '—'}
                      </Typography>
                      {detailProject.actualCompletionDate && (
                        <Typography variant="body2">
                          <strong>Actual Completion:</strong>{' '}
                          {detailProject.actualCompletionDate.slice(0, 10)}
                        </Typography>
                      )}
                      {detailProject.estimatedHours !== undefined && (
                        <Typography variant="body2">
                          <strong>Estimated Effort:</strong> {detailProject.estimatedHours} hrs
                        </Typography>
                      )}
                    </Box>
                  </Stack>
                  {detailProject.repositoryUrl && (
                    <Typography variant="body2">
                      <strong>Repository:</strong>{' '}
                      <a href={detailProject.repositoryUrl} target="_blank" rel="noopener noreferrer">
                        {detailProject.repositoryUrl}
                      </a>
                    </Typography>
                  )}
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
                      {detailProject.completedTaskCount ?? 0} of {detailProject.totalTaskCount ?? 0} eligible tasks completed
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

              {detailTab === 1 && (
                <Stack spacing={2}>
                  {hasPermission('project.update') && (
                    <Paper variant="outlined" sx={{ p: 2, bgcolor: '#F8FAFC' }}>
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems="center">
                        <TextField
                          size="small"
                          label="Milestone Title"
                          value={milestoneTitle}
                          onChange={(e) => setMilestoneTitle(e.target.value)}
                          fullWidth
                        />
                        <Box sx={{ minWidth: 165 }}>
                          <AppDatePicker
                            label="Due Date"
                            value={milestoneDueDate}
                            onChange={setMilestoneDueDate}
                          />
                        </Box>
                        <LoadingButton
                          size="small"
                          variant="contained"
                          loading={addingMilestone}
                          disabled={milestoneTitle.trim().length < 2}
                          onClick={() => void handleAddMilestone()}
                          sx={{ whiteSpace: 'nowrap' }}
                        >
                          Add Milestone
                        </LoadingButton>
                      </Stack>
                    </Paper>
                  )}
                  {milestones.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No milestones defined for this project yet.
                    </Typography>
                  ) : (
                    milestones.map((m) => (
                      <Paper key={m._id} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Box>
                            <Typography variant="body2" fontWeight={600}>
                              {m.title}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Due: {m.dueDate.slice(0, 10)}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <StatusChip status={m.status} />
                            {hasPermission('project.update') && (
                              <>
                                <IconButton
                                  size="small"
                                  color={m.status === 'completed' ? 'success' : 'default'}
                                  onClick={() => void handleCompleteMilestone(m)}
                                  title={m.status === 'completed' ? 'Reopen' : 'Mark Completed'}
                                >
                                  <CheckCircleOutlineIcon fontSize="small" />
                                </IconButton>
                                <IconButton
                                  size="small"
                                  color="error"
                                  onClick={() => void handleDeleteMilestone(m._id)}
                                  title="Delete Milestone"
                                >
                                  <DeleteOutlineIcon fontSize="small" />
                                </IconButton>
                              </>
                            )}
                          </Stack>
                        </Stack>
                      </Paper>
                    ))
                  )}
                </Stack>
              )}

              {detailTab === 2 && (
                <Stack spacing={2}>
                  {analytics ? (
                    <>
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <Paper variant="outlined" sx={{ p: 2, flex: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            Progress
                          </Typography>
                          <Typography variant="h5" fontWeight={700}>
                            {analytics.progress}%
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {analytics.completedTaskCount} / {analytics.totalTaskCount} tasks
                          </Typography>
                        </Paper>
                        <Paper variant="outlined" sx={{ p: 2, flex: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            Overdue Tasks
                          </Typography>
                          <Typography
                            variant="h5"
                            fontWeight={700}
                            color={analytics.overdueTaskCount > 0 ? 'error.main' : 'text.primary'}
                          >
                            {analytics.overdueTaskCount}
                          </Typography>
                        </Paper>
                        <Paper variant="outlined" sx={{ p: 2, flex: 1 }}>
                          <Typography variant="caption" color="text.secondary">
                            Milestones
                          </Typography>
                          <Typography variant="h5" fontWeight={700}>
                            {analytics.milestoneSummary.completed} / {analytics.milestoneSummary.total}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {analytics.milestoneSummary.delayed} delayed
                          </Typography>
                        </Paper>
                      </Stack>
                      <Divider />
                      <Typography variant="subtitle2" fontWeight={600}>
                        Task Breakdown
                      </Typography>
                      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                        {Object.entries(analytics.taskBreakdown).map(([k, v]) => (
                          <Chip
                            key={k}
                            label={`${k.replace(/_/g, ' ')}: ${v}`}
                            variant="outlined"
                            size="small"
                            sx={{ textTransform: 'capitalize' }}
                          />
                        ))}
                      </Stack>
                    </>
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Analytics unavailable.
                    </Typography>
                  )}
                </Stack>
              )}
            </>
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
