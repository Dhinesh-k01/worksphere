import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import AssignmentIndOutlinedIcon from '@mui/icons-material/AssignmentIndOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import { AxiosError } from 'axios';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { EmployeeItem, employeeService } from '../../services/employeeService';
import {
  EmployeeCapacitySummary,
  ProjectAssignmentItem,
  projectAssignmentService,
  ProjectAssignmentStatus,
  ResourceCapacityOverview,
} from '../../services/projectAssignmentService';
import { ProjectItem, projectService } from '../../services/projectService';

const TODAY_ISO = new Date().toISOString().slice(0, 10);

const STATUS_OPTIONS: Array<{ value: ProjectAssignmentStatus; label: string }> = [
  { value: 'active', label: 'Active' },
  { value: 'planned', label: 'Planned' },
  { value: 'paused', label: 'Paused' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

export const ProjectAssignmentsPage = () => {
  const { showSuccess, showError, showWarning } = useToast();
  const { hasPermission } = usePermission();
  const canManage = hasPermission('project.assignment.manage');

  const [tab, setTab] = useState(0);
  const [assignments, setAssignments] = useState<ProjectAssignmentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deadlineFilter, setDeadlineFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);

  // Capacity overview tab
  const [capacityOverview, setCapacityOverview] = useState<ResourceCapacityOverview | null>(null);
  const [loadingCapacity, setLoadingCapacity] = useState(false);
  const [utilFilter, setUtilFilter] = useState('');
  const [capSearch, setCapSearch] = useState('');

  // Create / Edit dialog
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectAssignmentItem | null>(null);
  const [projectId, setProjectId] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [assignedRole, setAssignedRole] = useState('');
  const [startDate, setStartDate] = useState(TODAY_ISO);
  const [expectedEndDate, setExpectedEndDate] = useState('');
  const [allocationPercentage, setAllocationPercentage] = useState<number>(50);
  const [estimatedWorkingHours, setEstimatedWorkingHours] = useState<string>('');
  const [responsibilities, setResponsibilities] = useState('');
  const [status, setStatus] = useState<ProjectAssignmentStatus>('active');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [empCapacity, setEmpCapacity] = useState<EmployeeCapacitySummary | null>(null);

  // History dialog
  const [historyTarget, setHistoryTarget] = useState<ProjectAssignmentItem | null>(null);

  const loadAssignments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await projectAssignmentService.list({
        page: page + 1,
        limit,
        search: search.trim() || undefined,
        projectId: projectFilter || undefined,
        status: statusFilter || undefined,
        upcomingDeadlineDays: deadlineFilter ? Number(deadlineFilter) : undefined,
      });
      setAssignments(res.items);
      setTotal(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      setError(axiosErr.response?.data?.message || 'Failed to load project assignments');
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, projectFilter, statusFilter, deadlineFilter]);

  const loadCapacity = useCallback(async () => {
    setLoadingCapacity(true);
    try {
      const data = await projectAssignmentService.getCapacityOverview({
        utilizationStatus: utilFilter || undefined,
        search: capSearch.trim() || undefined,
      });
      setCapacityOverview(data);
    } catch {
      showError('Failed to load resource capacity overview');
    } finally {
      setLoadingCapacity(false);
    }
  }, [utilFilter, capSearch, showError]);

  useEffect(() => {
    void loadAssignments();
  }, [loadAssignments]);

  useEffect(() => {
    if (tab === 1) {
      void loadCapacity();
    }
  }, [tab, loadCapacity]);

  useEffect(() => {
    if (!canManage) return;
    Promise.all([
      projectService.list({ page: 1, limit: 100 }),
      employeeService.list({ page: 1, limit: 100, employmentStatus: 'active' }),
    ])
      .then(([pRes, eRes]) => {
        setProjects(pRes.items);
        setEmployees(eRes.items);
      })
      .catch(() => undefined);
  }, [canManage]);

  useEffect(() => {
    if (!formOpen || !employeeId) {
      setEmpCapacity(null);
      return;
    }
    projectAssignmentService
      .getEmployeeCapacity(employeeId)
      .then(setEmpCapacity)
      .catch(() => setEmpCapacity(null));
  }, [formOpen, employeeId]);

  const openCreate = () => {
    setEditing(null);
    setProjectId('');
    setEmployeeId('');
    setAssignedRole('');
    setStartDate(TODAY_ISO);
    setExpectedEndDate('');
    setAllocationPercentage(50);
    setEstimatedWorkingHours('');
    setResponsibilities('');
    setStatus('active');
    setNote('');
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (item: ProjectAssignmentItem) => {
    setEditing(item);
    setProjectId(item.projectId?._id ?? '');
    setEmployeeId(item.employeeId?._id ?? '');
    setAssignedRole(item.assignedRole);
    setStartDate(item.startDate.slice(0, 10));
    setExpectedEndDate(item.expectedEndDate ? item.expectedEndDate.slice(0, 10) : '');
    setAllocationPercentage(item.allocationPercentage);
    setEstimatedWorkingHours(
      item.estimatedWorkingHours !== undefined ? String(item.estimatedWorkingHours) : ''
    );
    setResponsibilities(item.responsibilities ?? '');
    setStatus(item.status);
    setNote('');
    setFormError(null);
    setFormOpen(true);
  };

  const openHistory = async (item: ProjectAssignmentItem) => {
    setHistoryTarget(item);
    try {
      const full = await projectAssignmentService.getById(item._id);
      setHistoryTarget(full);
    } catch {
      // keep initial item
    }
  };

  const handleSave = async () => {
    if (!editing && (!projectId || !employeeId)) {
      setFormError('Project and employee are required');
      return;
    }
    if (assignedRole.trim().length < 2) {
      setFormError('Assigned role is required');
      return;
    }
    if (allocationPercentage < 1 || allocationPercentage > 200) {
      setFormError('Allocation percentage must be between 1 and 200');
      return;
    }

    setSaving(true);
    setFormError(null);
    try {
      const estHours = estimatedWorkingHours.trim() ? Number(estimatedWorkingHours) : undefined;
      if (editing) {
        const res = await projectAssignmentService.update(editing._id, {
          assignedRole: assignedRole.trim(),
          startDate,
          expectedEndDate: expectedEndDate || null,
          allocationPercentage,
          estimatedWorkingHours: estHours,
          responsibilities: responsibilities.trim(),
          status,
          note: note.trim() || undefined,
          allowOverAllocation: true,
        });
        if (res.overAllocationWarning) showWarning(res.overAllocationWarning);
        showSuccess('Project assignment updated');
      } else {
        const res = await projectAssignmentService.create({
          projectId,
          employeeId,
          assignedRole: assignedRole.trim(),
          startDate,
          expectedEndDate: expectedEndDate || null,
          allocationPercentage,
          estimatedWorkingHours: estHours,
          responsibilities: responsibilities.trim(),
          status,
          allowOverAllocation: true,
        });
        if (res.overAllocationWarning) showWarning(res.overAllocationWarning);
        showSuccess('Project assignment created');
      }
      setFormOpen(false);
      await loadAssignments();
      if (tab === 1) await loadCapacity();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      const msg = axiosErr.response?.data?.message || 'Failed to save assignment';
      setFormError(msg);
      showError(msg);
    } finally {
      setSaving(false);
    }
  };

  const projectedTotal = empCapacity
    ? editing && editing.status === 'active'
      ? empCapacity.totalAllocationPercentage -
        editing.allocationPercentage +
        (status === 'active' ? allocationPercentage : 0)
      : empCapacity.totalAllocationPercentage + (status === 'active' ? allocationPercentage : 0)
    : 0;

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" fontWeight={700} gutterBottom>
            Project Assignments & Resource Allocation
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Assign employees to projects, monitor capacity against configured working schedules, and prevent over-allocation.
          </Typography>
        </Box>
        {canManage && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreate}>
            Assign Resource
          </Button>
        )}
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}>
          <Tab label="Assignments" />
          <Tab label="Resource Capacity & Utilization" />
        </Tabs>

        {tab === 0 && (
          <Box>
            <DataTableToolbar
              search={search}
              onSearchChange={(val) => {
                setSearch(val);
                setPage(0);
              }}
              searchPlaceholder="Search project, employee, or role..."
              hasActiveFilters={Boolean(projectFilter || statusFilter || deadlineFilter)}
              onClearAll={() => {
                setSearch('');
                setProjectFilter('');
                setStatusFilter('');
                setDeadlineFilter('');
                setPage(0);
              }}
            >
              {projects.length > 0 && (
                <FilterSelect
                  label="Project"
                  value={projectFilter}
                  onChange={(val) => {
                    setProjectFilter(val);
                    setPage(0);
                  }}
                  options={projects.map((p) => ({ value: p._id, label: `${p.name} (${p.code})` }))}
                />
              )}
              <FilterSelect
                label="Status"
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(0);
                }}
                options={STATUS_OPTIONS}
              />
              <FilterSelect
                label="Deadlines"
                value={deadlineFilter}
                onChange={(val) => {
                  setDeadlineFilter(val);
                  setPage(0);
                }}
                options={[
                  { value: '7', label: 'Ending in 7 days' },
                  { value: '14', label: 'Ending in 14 days' },
                  { value: '30', label: 'Ending in 30 days' },
                ]}
              />
            </DataTableToolbar>

            {loading ? (
              <Box sx={{ p: 2.5 }}>
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton key={idx} height={48} sx={{ mb: 1 }} />
                ))}
              </Box>
            ) : assignments.length === 0 ? (
              <EmptyState
                icon={<AssignmentIndOutlinedIcon />}
                title="No project assignments found"
                description="Assign employees to projects to track resource allocation and capacity."
                actionLabel={canManage ? 'Assign Resource' : undefined}
                onAction={canManage ? openCreate : undefined}
              />
            ) : (
              <>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Employee</TableCell>
                        <TableCell>Project</TableCell>
                        <TableCell>Role</TableCell>
                        <TableCell>Timeline</TableCell>
                        <TableCell>Allocation</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {assignments.map((a) => (
                        <TableRow key={a._id} hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {a.employeeId?.firstName} {a.employeeId?.lastName}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {a.employeeId?.employeeCode}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {a.projectId?.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {a.projectId?.code}
                            </Typography>
                          </TableCell>
                          <TableCell>{a.assignedRole}</TableCell>
                          <TableCell>
                            <Typography variant="body2">
                              {a.startDate.slice(0, 10)} →{' '}
                              {a.expectedEndDate ? a.expectedEndDate.slice(0, 10) : 'Ongoing'}
                            </Typography>
                            {a.estimatedWorkingHours !== undefined && (
                              <Typography variant="caption" color="text.secondary">
                                Est: {a.estimatedWorkingHours} hrs
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={`${a.allocationPercentage}%`}
                              color={a.allocationPercentage > 100 ? 'error' : 'primary'}
                              variant="outlined"
                            />
                          </TableCell>
                          <TableCell>
                            <StatusChip status={a.status} />
                          </TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                              <Tooltip title="Assignment History">
                                <IconButton size="small" onClick={() => void openHistory(a)}>
                                  <HistoryOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              {canManage && (
                                <Tooltip title="Edit Assignment">
                                  <IconButton size="small" onClick={() => openEdit(a)}>
                                    <EditOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                            </Stack>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
                <TablePagination
                  component="div"
                  count={total}
                  page={page}
                  onPageChange={(_e, next) => setPage(next)}
                  rowsPerPage={limit}
                  onRowsPerPageChange={(e) => {
                    setLimit(parseInt(e.target.value, 10));
                    setPage(0);
                  }}
                />
              </>
            )}
          </Box>
        )}

        {tab === 1 && (
          <Box sx={{ p: 2.5 }}>
            {loadingCapacity ? (
              <LinearProgress />
            ) : capacityOverview ? (
              <Stack spacing={2.5}>
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <Paper variant="outlined" sx={{ p: 1.75, flex: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      Configured Weekly Schedule
                    </Typography>
                    <Typography variant="h6" fontWeight={700}>
                      {capacityOverview.weeklyCapacityHours} hrs / week
                    </Typography>
                  </Paper>
                  <Paper variant="outlined" sx={{ p: 1.75, flex: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      Over-Allocated
                    </Typography>
                    <Typography variant="h6" fontWeight={700} color="error.main">
                      {capacityOverview.summary.overAllocated}
                    </Typography>
                  </Paper>
                  <Paper variant="outlined" sx={{ p: 1.75, flex: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      Optimal (70–100%)
                    </Typography>
                    <Typography variant="h6" fontWeight={700} color="success.main">
                      {capacityOverview.summary.optimal}
                    </Typography>
                  </Paper>
                  <Paper variant="outlined" sx={{ p: 1.75, flex: 1 }}>
                    <Typography variant="caption" color="text.secondary">
                      Under-Utilized / Unallocated
                    </Typography>
                    <Typography variant="h6" fontWeight={700} color="warning.main">
                      {capacityOverview.summary.underUtilized + capacityOverview.summary.unallocated}
                    </Typography>
                  </Paper>
                </Stack>

                <DataTableToolbar
                  search={capSearch}
                  onSearchChange={setCapSearch}
                  searchPlaceholder="Search employee..."
                  hasActiveFilters={Boolean(utilFilter)}
                  onClearAll={() => {
                    setCapSearch('');
                    setUtilFilter('');
                  }}
                >
                  <FilterSelect
                    label="Utilization"
                    value={utilFilter}
                    onChange={setUtilFilter}
                    options={[
                      { value: 'over_allocated', label: 'Over-Allocated' },
                      { value: 'optimal', label: 'Optimal' },
                      { value: 'under_utilized', label: 'Under-Utilized' },
                      { value: 'unallocated', label: 'Unallocated' },
                    ]}
                  />
                </DataTableToolbar>

                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Employee</TableCell>
                        <TableCell>Active Projects</TableCell>
                        <TableCell>Allocated %</TableCell>
                        <TableCell>Available %</TableCell>
                        <TableCell>Assigned Weekly Hrs</TableCell>
                        <TableCell>Status</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {capacityOverview.employees.map((row) => (
                        <TableRow key={row.employee._id} hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {row.employee.firstName} {row.employee.lastName}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {row.employee.employeeCode} · {row.employee.designation || 'Staff'}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {row.activeProjects.length === 0 ? (
                              <Typography variant="caption" color="text.secondary">
                                None
                              </Typography>
                            ) : (
                              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                                {row.activeProjects.map((ap) => (
                                  <Chip
                                    key={ap.assignmentId}
                                    size="small"
                                    variant="outlined"
                                    label={`${ap.project?.code ?? 'PRJ'} (${ap.allocationPercentage}%)`}
                                  />
                                ))}
                              </Stack>
                            )}
                          </TableCell>
                          <TableCell>
                            <Typography
                              variant="body2"
                              fontWeight={700}
                              color={row.totalAllocationPercentage > 100 ? 'error.main' : 'text.primary'}
                            >
                              {row.totalAllocationPercentage}%
                            </Typography>
                          </TableCell>
                          <TableCell>{row.availableCapacityPercentage}%</TableCell>
                          <TableCell>
                            {row.assignedWeeklyHours} / {row.weeklyCapacityHours} hrs
                          </TableCell>
                          <TableCell>
                            <StatusChip status={row.utilizationStatus} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Stack>
            ) : null}
          </Box>
        )}
      </Paper>

      {/* Create / Edit Assignment Dialog */}
      <Dialog open={formOpen} onClose={() => setFormOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editing ? 'Edit Project Assignment' : 'Assign Resource to Project'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {formError && <Alert severity="error">{formError}</Alert>}
            <TextField
              select
              label="Project"
              required
              fullWidth
              size="small"
              disabled={Boolean(editing)}
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
            >
              {projects.map((p) => (
                <MenuItem key={p._id} value={p._id}>
                  {p.name} ({p.code})
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Employee"
              required
              fullWidth
              size="small"
              disabled={Boolean(editing)}
              value={employeeId}
              onChange={(e) => setEmployeeId(e.target.value)}
            >
              {employees.map((emp) => (
                <MenuItem key={emp._id} value={emp._id}>
                  {emp.firstName} {emp.lastName} ({emp.employeeCode})
                </MenuItem>
              ))}
            </TextField>

            {empCapacity && (
              <Alert severity={projectedTotal > 100 ? 'warning' : 'info'}>
                Current active allocation: <strong>{empCapacity.totalAllocationPercentage}%</strong> ·
                Projected total: <strong>{projectedTotal}%</strong> (Schedule: {empCapacity.weeklyCapacityHours} hrs/wk)
                {projectedTotal > 100 && ' — Exceeds 100% capacity!'}
              </Alert>
            )}

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Assigned Role"
                required
                fullWidth
                size="small"
                placeholder="e.g. Backend Developer, Tech Lead"
                value={assignedRole}
                onChange={(e) => setAssignedRole(e.target.value)}
              />
              <TextField
                select
                label="Status"
                fullWidth
                size="small"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProjectAssignmentStatus)}
              >
                {STATUS_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Allocation (%)"
                type="number"
                required
                fullWidth
                size="small"
                inputProps={{ min: 1, max: 200 }}
                value={allocationPercentage}
                onChange={(e) => setAllocationPercentage(Number(e.target.value))}
              />
              <TextField
                label="Estimated Hours (Optional)"
                type="number"
                fullWidth
                size="small"
                inputProps={{ min: 0 }}
                value={estimatedWorkingHours}
                onChange={(e) => setEstimatedWorkingHours(e.target.value)}
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <AppDatePicker label="Start Date" required value={startDate} onChange={setStartDate} />
              <AppDatePicker
                label="Expected End Date"
                minDate={startDate}
                value={expectedEndDate}
                onChange={setExpectedEndDate}
              />
            </Stack>

            <TextField
              label="Responsibilities"
              multiline
              minRows={2}
              fullWidth
              size="small"
              value={responsibilities}
              onChange={(e) => setResponsibilities(e.target.value)}
            />

            {editing && (
              <TextField
                label="Change Note (Optional)"
                fullWidth
                size="small"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 2 }}>
          <Button onClick={() => setFormOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <LoadingButton variant="contained" loading={saving} onClick={() => void handleSave()}>
            {editing ? 'Save Changes' : 'Create Assignment'}
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Assignment History Dialog */}
      <Dialog open={Boolean(historyTarget)} onClose={() => setHistoryTarget(null)} maxWidth="sm" fullWidth>
        <DialogTitle>
          Assignment History — {historyTarget?.employeeId?.firstName} {historyTarget?.employeeId?.lastName}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.25}>
            {historyTarget?.history?.length ? (
              historyTarget.history.map((h, idx) => (
                <Paper key={h._id || idx} variant="outlined" sx={{ p: 1.5 }}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2" fontWeight={600} sx={{ textTransform: 'capitalize' }}>
                      {h.action.replace(/_/g, ' ')}
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(h.changedAt).toLocaleString()}
                    </Typography>
                  </Stack>
                  {(h.previousAllocation !== undefined || h.newAllocation !== undefined) && (
                    <Typography variant="caption" display="block">
                      Allocation: {h.previousAllocation ?? '—'}% → {h.newAllocation ?? '—'}%
                    </Typography>
                  )}
                  {(h.previousStatus || h.newStatus) && (
                    <Typography variant="caption" display="block">
                      Status: {h.previousStatus ?? '—'} → {h.newStatus ?? '—'}
                    </Typography>
                  )}
                  {h.note && (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                      {h.note}
                    </Typography>
                  )}
                </Paper>
              ))
            ) : (
              <Typography variant="body2" color="text.secondary">
                No history entries recorded.
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryTarget(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
