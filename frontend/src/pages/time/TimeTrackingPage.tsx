import { useCallback, useEffect, useState } from 'react';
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
  FormControlLabel,
  IconButton,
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
import CheckIcon from '@mui/icons-material/Check';
import CloseIcon from '@mui/icons-material/Close';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import PauseIcon from '@mui/icons-material/Pause';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import StopIcon from '@mui/icons-material/Stop';
import TimerOutlinedIcon from '@mui/icons-material/TimerOutlined';
import { AxiosError } from 'axios';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import { ProjectItem, projectService } from '../../services/projectService';
import { TaskItem, taskService } from '../../services/taskService';
import {
  ActiveTimerItem,
  formatMinutes,
  TimeEntryItem,
  TimeSummary,
  timeTrackingService,
} from '../../services/timeTrackingService';

const formatElapsedHMS = (timer: ActiveTimerItem | null, nowMs: number): string => {
  if (!timer) return '00:00:00';
  const startMs = new Date(timer.startedAt).getTime();
  const totalElapsed = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const currentPause =
    timer.status === 'paused' && timer.pausedAt
      ? Math.max(0, Math.floor((nowMs - new Date(timer.pausedAt).getTime()) / 1000))
      : 0;
  const worked = Math.max(0, totalElapsed - (timer.accumulatedBreakSeconds || 0) - currentPause);
  const h = Math.floor(worked / 3600);
  const m = Math.floor((worked % 3600) / 60);
  const s = worked % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const toLocalDatetimeInput = (iso?: string) => {
  const d = iso ? new Date(iso) : new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const TimeTrackingPage = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission, hasAnyPermission } = usePermission();
  const canCreate = hasPermission('time_entry.create');
  const canUpdate = hasPermission('time_entry.update');
  const canApprove = hasPermission('time_entry.approve');
  const canViewTeam = hasAnyPermission(['time_entry.read.team', 'time_entry.approve']);

  const [tab, setTab] = useState(0);
  const [activeTimer, setActiveTimer] = useState<ActiveTimerItem | null>(null);
  const [nowMs, setNowMs] = useState(Date.now());
  const [timerBusy, setTimerBusy] = useState(false);

  // Timer start controls
  const [timerProjectId, setTimerProjectId] = useState('');
  const [timerTaskId, setTimerTaskId] = useState('');
  const [timerDescription, setTimerDescription] = useState('');
  const [timerBillable, setTimerBillable] = useState(true);

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [summary, setSummary] = useState<TimeSummary | null>(null);

  // Entries table
  const [entries, setEntries] = useState<TimeEntryItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  // Manual entry / Edit dialog
  const [entryDialogOpen, setEntryDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TimeEntryItem | null>(null);
  const [mProjectId, setMProjectId] = useState('');
  const [mTaskId, setMTaskId] = useState('');
  const [mStartTime, setMStartTime] = useState(toLocalDatetimeInput());
  const [mEndTime, setMEndTime] = useState(toLocalDatetimeInput());
  const [mBreakMinutes, setMBreakMinutes] = useState(0);
  const [mDescription, setMDescription] = useState('');
  const [mBillable, setMBillable] = useState(true);
  const [mReason, setMReason] = useState('');
  const [savingEntry, setSavingEntry] = useState(false);

  // Reject reason dialog
  const [rejectTarget, setRejectTarget] = useState<TimeEntryItem | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const scope: 'mine' | 'team' = tab === 2 && canViewTeam ? 'team' : 'mine';

  const loadTimerAndSummary = useCallback(async () => {
    try {
      const [timer, sum] = await Promise.all([
        timeTrackingService.getActiveTimer(),
        timeTrackingService.getSummary(scope),
      ]);
      setActiveTimer(timer);
      setSummary(sum);
    } catch {
      // ignore
    }
  }, [scope]);

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const res = await timeTrackingService.listEntries({
        page: page + 1,
        limit,
        scope,
        search: search.trim() || undefined,
        projectId: projectFilter || undefined,
        approvalStatus: statusFilter || undefined,
      });
      setEntries(res.items);
      setTotal(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load time entries');
    } finally {
      setLoading(false);
    }
  }, [page, limit, scope, search, projectFilter, statusFilter, showError]);

  useEffect(() => {
    void loadTimerAndSummary();
  }, [loadTimerAndSummary]);

  useEffect(() => {
    void loadEntries();
  }, [loadEntries]);

  useEffect(() => {
    projectService
      .list({ page: 1, limit: 100 })
      .then((res) => setProjects(res.items))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const pid = timerProjectId || mProjectId;
    if (!pid) {
      setTasks([]);
      return;
    }
    taskService
      .list({ page: 1, limit: 100, projectId: pid })
      .then((res) => setTasks(res.items))
      .catch(() => setTasks([]));
  }, [timerProjectId, mProjectId]);

  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return;
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeTimer]);

  useSocketEvent<ActiveTimerItem | null>('timer:updated', (timer) => {
    setActiveTimer(timer);
    setNowMs(Date.now());
  });

  const handleStartTimer = async () => {
    if (!timerProjectId) {
      showError('Please select a project to start the timer');
      return;
    }
    setTimerBusy(true);
    try {
      const timer = await timeTrackingService.startTimer({
        projectId: timerProjectId,
        taskId: timerTaskId || null,
        description: timerDescription.trim(),
        billable: timerBillable,
        clientRequestId: `start-${Date.now()}`,
      });
      setActiveTimer(timer);
      setNowMs(Date.now());
      showSuccess('Timer started');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to start timer');
    } finally {
      setTimerBusy(false);
    }
  };

  const handlePauseTimer = async () => {
    setTimerBusy(true);
    try {
      const timer = await timeTrackingService.pauseTimer();
      setActiveTimer(timer);
      setNowMs(Date.now());
    } catch {
      showError('Failed to pause timer');
    } finally {
      setTimerBusy(false);
    }
  };

  const handleResumeTimer = async () => {
    setTimerBusy(true);
    try {
      const timer = await timeTrackingService.resumeTimer();
      setActiveTimer(timer);
      setNowMs(Date.now());
    } catch {
      showError('Failed to resume timer');
    } finally {
      setTimerBusy(false);
    }
  };

  const handleStopTimer = async () => {
    setTimerBusy(true);
    try {
      await timeTrackingService.stopTimer({
        description: timerDescription.trim() || undefined,
        clientRequestId: `stop-${Date.now()}`,
      });
      setActiveTimer(null);
      setTimerDescription('');
      showSuccess('Timer stopped and entry saved');
      await Promise.all([loadTimerAndSummary(), loadEntries()]);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to stop timer');
    } finally {
      setTimerBusy(false);
    }
  };

  const openManualCreate = () => {
    setEditingEntry(null);
    setMProjectId(projects[0]?._id ?? '');
    setMTaskId('');
    const now = new Date();
    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    setMStartTime(toLocalDatetimeInput(oneHourAgo.toISOString()));
    setMEndTime(toLocalDatetimeInput(now.toISOString()));
    setMBreakMinutes(0);
    setMDescription('');
    setMBillable(true);
    setMReason('');
    setEntryDialogOpen(true);
  };

  const openEditEntry = (e: TimeEntryItem) => {
    setEditingEntry(e);
    setMProjectId(e.projectId?._id ?? '');
    setMTaskId(e.taskId?._id ?? '');
    setMStartTime(toLocalDatetimeInput(e.startTime));
    setMEndTime(toLocalDatetimeInput(e.endTime));
    setMBreakMinutes(e.breakMinutes ?? 0);
    setMDescription(e.description);
    setMBillable(e.billable);
    setMReason('');
    setEntryDialogOpen(true);
  };

  const handleSaveEntry = async () => {
    if (!mProjectId || mDescription.trim().length < 2) {
      showError('Project and description are required');
      return;
    }
    setSavingEntry(true);
    try {
      if (editingEntry) {
        await timeTrackingService.updateEntry(editingEntry._id, {
          projectId: mProjectId,
          taskId: mTaskId || null,
          startTime: new Date(mStartTime).toISOString(),
          endTime: new Date(mEndTime).toISOString(),
          breakMinutes: mBreakMinutes,
          description: mDescription.trim(),
          billable: mBillable,
          reason: mReason.trim() || undefined,
        });
        showSuccess('Time entry updated');
      } else {
        await timeTrackingService.createManualEntry({
          projectId: mProjectId,
          taskId: mTaskId || null,
          startTime: new Date(mStartTime).toISOString(),
          endTime: new Date(mEndTime).toISOString(),
          breakMinutes: mBreakMinutes,
          description: mDescription.trim(),
          billable: mBillable,
          clientRequestId: `manual-${Date.now()}`,
        });
        showSuccess('Manual time entry created');
      }
      setEntryDialogOpen(false);
      await Promise.all([loadTimerAndSummary(), loadEntries()]);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to save time entry');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleApprove = async (entry: TimeEntryItem) => {
    try {
      await timeTrackingService.reviewEntry(entry._id, { status: 'approved' });
      showSuccess('Time entry approved');
      await loadEntries();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to approve');
    }
  };

  const handleReject = async () => {
    if (!rejectTarget || rejectReason.trim().length < 2) return;
    try {
      await timeTrackingService.reviewEntry(rejectTarget._id, {
        status: 'rejected',
        reason: rejectReason.trim(),
      });
      showSuccess('Time entry rejected');
      setRejectTarget(null);
      setRejectReason('');
      await loadEntries();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to reject');
    }
  };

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
            Time Tracking
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Track live project & task working hours or log manual entries in Asia/Kolkata business time.
          </Typography>
        </Box>
        {canCreate && (
          <Button variant="outlined" startIcon={<AddIcon />} onClick={openManualCreate}>
            Manual Time Entry
          </Button>
        )}
      </Stack>

      {/* Live Active Timer Panel */}
      {canCreate && (
        <Paper variant="outlined" sx={{ p: 2.5, mb: 3, borderRadius: 2, bgcolor: '#F8FAFC' }}>
          {activeTimer ? (
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              justifyContent="space-between"
              alignItems={{ xs: 'flex-start', md: 'center' }}
              spacing={2}
            >
              <Box>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Chip
                    size="small"
                    color={activeTimer.status === 'running' ? 'success' : 'warning'}
                    label={activeTimer.status === 'running' ? 'RUNNING' : 'PAUSED'}
                  />
                  <Typography variant="subtitle1" fontWeight={700}>
                    {activeTimer.projectId?.name} ({activeTimer.projectId?.code})
                  </Typography>
                  {activeTimer.taskId && (
                    <Chip size="small" variant="outlined" label={activeTimer.taskId.title} />
                  )}
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                  {activeTimer.description || 'Work in progress'} ·{' '}
                  {activeTimer.billable ? 'Billable' : 'Non-billable'}
                </Typography>
              </Box>
              <Stack direction="row" spacing={1.5} alignItems="center">
                <Typography variant="h4" fontWeight={700} fontFamily="monospace">
                  {formatElapsedHMS(activeTimer, nowMs)}
                </Typography>
                {activeTimer.status === 'running' ? (
                  <LoadingButton
                    variant="outlined"
                    color="warning"
                    startIcon={<PauseIcon />}
                    loading={timerBusy}
                    onClick={() => void handlePauseTimer()}
                  >
                    Pause
                  </LoadingButton>
                ) : (
                  <LoadingButton
                    variant="outlined"
                    color="success"
                    startIcon={<PlayArrowIcon />}
                    loading={timerBusy}
                    onClick={() => void handleResumeTimer()}
                  >
                    Resume
                  </LoadingButton>
                )}
                <LoadingButton
                  variant="contained"
                  color="error"
                  startIcon={<StopIcon />}
                  loading={timerBusy}
                  onClick={() => void handleStopTimer()}
                >
                  Stop & Save
                </LoadingButton>
              </Stack>
            </Stack>
          ) : (
            <Stack
              direction={{ xs: 'column', md: 'row' }}
              spacing={1.5}
              alignItems={{ xs: 'stretch', md: 'center' }}
            >
              <TextField
                select
                size="small"
                label="Project"
                value={timerProjectId}
                onChange={(e) => {
                  setTimerProjectId(e.target.value);
                  setTimerTaskId('');
                }}
                sx={{ minWidth: { md: 200 }, flexShrink: 0 }}
              >
                {projects.map((p) => (
                  <MenuItem key={p._id} value={p._id}>
                    {p.name} ({p.code})
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Task (Optional)"
                value={timerTaskId}
                onChange={(e) => setTimerTaskId(e.target.value)}
                sx={{ minWidth: 180 }}
                disabled={!timerProjectId}
              >
                <MenuItem value="">No specific task</MenuItem>
                {tasks.map((t) => (
                  <MenuItem key={t._id} value={t._id}>
                    {t.title}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                size="small"
                label="What are you working on?"
                fullWidth
                value={timerDescription}
                onChange={(e) => setTimerDescription(e.target.value)}
              />
              <FormControlLabel
                sx={{ whiteSpace: 'nowrap', flexShrink: 0, m: 0 }}
                control={
                  <Checkbox
                    checked={timerBillable}
                    onChange={(e) => setTimerBillable(e.target.checked)}
                  />
                }
                label="Billable"
              />
              <LoadingButton
                variant="contained"
                startIcon={<PlayArrowIcon />}
                loading={timerBusy}
                onClick={() => void handleStartTimer()}
                sx={{ whiteSpace: 'nowrap', flexShrink: 0, height: 40, px: 2.5 }}
              >
                Start Timer
              </LoadingButton>
            </Stack>
          )}
        </Paper>
      )}

      {/* Summary Cards */}
      {summary && (
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 3 }}>
          <Paper variant="outlined" sx={{ p: 2, flex: 1, borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary">
              Today
            </Typography>
            <Typography variant="h5" fontWeight={700}>
              {formatMinutes(summary.todayMinutes)}
            </Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2, flex: 1, borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary">
              Last 7 Days
            </Typography>
            <Typography variant="h5" fontWeight={700}>
              {formatMinutes(summary.weeklyMinutes)}
            </Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2, flex: 1, borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary">
              This Month
            </Typography>
            <Typography variant="h5" fontWeight={700}>
              {formatMinutes(summary.monthlyMinutes)}
            </Typography>
          </Paper>
          <Paper variant="outlined" sx={{ p: 2, flex: 1, borderRadius: 2 }}>
            <Typography variant="caption" color="text.secondary">
              Billable / Non-Billable (Month)
            </Typography>
            <Typography variant="h6" fontWeight={700}>
              {formatMinutes(summary.billableMinutes)} / {formatMinutes(summary.nonBillableMinutes)}
            </Typography>
          </Paper>
        </Stack>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <Tabs
          value={tab}
          onChange={(_e, v) => {
            setTab(v);
            setPage(0);
          }}
          sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab label="My Time Entries" />
          <Tab label="Project Breakdown" />
          {canViewTeam && <Tab label="Team Time & Approvals" />}
        </Tabs>

        {(tab === 0 || tab === 2) && (
          <Box>
            <DataTableToolbar
              search={search}
              onSearchChange={(val) => {
                setSearch(val);
                setPage(0);
              }}
              searchPlaceholder="Search description..."
              hasActiveFilters={Boolean(projectFilter || statusFilter)}
              onClearAll={() => {
                setSearch('');
                setProjectFilter('');
                setStatusFilter('');
                setPage(0);
              }}
            >
              <FilterSelect
                label="Project"
                value={projectFilter}
                onChange={(val) => {
                  setProjectFilter(val);
                  setPage(0);
                }}
                options={projects.map((p) => ({ value: p._id, label: `${p.name} (${p.code})` }))}
              />
              <FilterSelect
                label="Approval"
                value={statusFilter}
                onChange={(val) => {
                  setStatusFilter(val);
                  setPage(0);
                }}
                options={[
                  { value: 'pending', label: 'Pending' },
                  { value: 'approved', label: 'Approved' },
                  { value: 'rejected', label: 'Rejected' },
                ]}
              />
            </DataTableToolbar>

            {loading ? (
              <Box sx={{ p: 2.5 }}>
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton key={idx} height={48} sx={{ mb: 1 }} />
                ))}
              </Box>
            ) : entries.length === 0 ? (
              <EmptyState
                icon={<TimerOutlinedIcon />}
                title="No time entries recorded"
                description="Start a timer or log a manual time entry to track your work."
              />
            ) : (
              <>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Date</TableCell>
                        {tab === 2 && <TableCell>Employee</TableCell>}
                        <TableCell>Project & Task</TableCell>
                        <TableCell>Description</TableCell>
                        <TableCell>Duration</TableCell>
                        <TableCell>Type</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {entries.map((e) => (
                        <TableRow key={e._id} hover>
                          <TableCell>{e.dateKey}</TableCell>
                          {tab === 2 && (
                            <TableCell>
                              {e.employeeId?.firstName} {e.employeeId?.lastName}
                            </TableCell>
                          )}
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {e.projectId?.name}
                            </Typography>
                            {e.taskId && (
                              <Typography variant="caption" color="text.secondary">
                                {e.taskId.title}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">{e.description}</Typography>
                            {e.rejectionReason && (
                              <Typography variant="caption" color="error">
                                Rejected: {e.rejectionReason}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {formatMinutes(e.durationMinutes)}
                            </Typography>
                            {e.breakMinutes > 0 && (
                              <Typography variant="caption" color="text.secondary">
                                Break: {e.breakMinutes}m
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={0.5}>
                              <Chip
                                size="small"
                                label={e.entrySource}
                                variant="outlined"
                                sx={{ textTransform: 'capitalize' }}
                              />
                              <Chip
                                size="small"
                                label={e.billable ? 'Billable' : 'Non-billable'}
                                color={e.billable ? 'primary' : 'default'}
                                variant="outlined"
                              />
                            </Stack>
                          </TableCell>
                          <TableCell>
                            <StatusChip status={e.approvalStatus} />
                          </TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                              {canUpdate && e.approvalStatus !== 'approved' && !e.timesheetId && (
                                <Tooltip title="Edit Entry">
                                  <IconButton size="small" onClick={() => openEditEntry(e)}>
                                    <EditOutlinedIcon fontSize="small" />
                                  </IconButton>
                                </Tooltip>
                              )}
                              {tab === 2 && canApprove && e.approvalStatus === 'pending' && (
                                <>
                                  <Tooltip title="Approve">
                                    <IconButton
                                      size="small"
                                      color="success"
                                      onClick={() => void handleApprove(e)}
                                    >
                                      <CheckIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                  <Tooltip title="Reject">
                                    <IconButton
                                      size="small"
                                      color="error"
                                      onClick={() => setRejectTarget(e)}
                                    >
                                      <CloseIcon fontSize="small" />
                                    </IconButton>
                                  </Tooltip>
                                </>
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
            {summary && summary.byProject.length > 0 ? (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Project</TableCell>
                      <TableCell>Code</TableCell>
                      <TableCell>Total Tracked (Month)</TableCell>
                      <TableCell>Billable Hours</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {summary.byProject.map((bp) => (
                      <TableRow key={bp.projectId}>
                        <TableCell>{bp.name}</TableCell>
                        <TableCell>{bp.code}</TableCell>
                        <TableCell>{formatMinutes(bp.minutes)}</TableCell>
                        <TableCell>{formatMinutes(bp.billableMinutes)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            ) : (
              <Typography variant="body2" color="text.secondary">
                No project hours tracked this month.
              </Typography>
            )}
          </Box>
        )}
      </Paper>

      {/* Manual Entry / Edit Dialog */}
      <Dialog open={entryDialogOpen} onClose={() => setEntryDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingEntry ? 'Edit Time Entry' : 'Log Manual Time Entry'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField
              select
              label="Project"
              required
              fullWidth
              size="small"
              value={mProjectId}
              onChange={(e) => {
                setMProjectId(e.target.value);
                setMTaskId('');
              }}
            >
              {projects.map((p) => (
                <MenuItem key={p._id} value={p._id}>
                  {p.name} ({p.code})
                </MenuItem>
              ))}
            </TextField>
            <TextField
              select
              label="Task (Optional)"
              fullWidth
              size="small"
              value={mTaskId}
              onChange={(e) => setMTaskId(e.target.value)}
            >
              <MenuItem value="">No specific task</MenuItem>
              {tasks.map((t) => (
                <MenuItem key={t._id} value={t._id}>
                  {t.title}
                </MenuItem>
              ))}
            </TextField>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Start Time"
                type="datetime-local"
                fullWidth
                size="small"
                InputLabelProps={{ shrink: true }}
                value={mStartTime}
                onChange={(e) => setMStartTime(e.target.value)}
              />
              <TextField
                label="End Time"
                type="datetime-local"
                fullWidth
                size="small"
                InputLabelProps={{ shrink: true }}
                value={mEndTime}
                onChange={(e) => setMEndTime(e.target.value)}
              />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
              <TextField
                label="Break (Minutes)"
                type="number"
                size="small"
                fullWidth
                inputProps={{ min: 0, max: 480 }}
                value={mBreakMinutes}
                onChange={(e) => setMBreakMinutes(Number(e.target.value))}
              />
              <FormControlLabel
                control={
                  <Checkbox checked={mBillable} onChange={(e) => setMBillable(e.target.checked)} />
                }
                label="Billable"
              />
            </Stack>
            <TextField
              label="Work Description"
              required
              multiline
              minRows={2}
              fullWidth
              size="small"
              value={mDescription}
              onChange={(e) => setMDescription(e.target.value)}
            />
            {editingEntry && (
              <TextField
                label="Reason for Correction"
                fullWidth
                size="small"
                value={mReason}
                onChange={(e) => setMReason(e.target.value)}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEntryDialogOpen(false)} disabled={savingEntry}>
            Cancel
          </Button>
          <LoadingButton variant="contained" loading={savingEntry} onClick={() => void handleSaveEntry()}>
            Save Entry
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Reject Reason Dialog */}
      <Dialog open={Boolean(rejectTarget)} onClose={() => setRejectTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Reject Time Entry</DialogTitle>
        <DialogContent>
          <Alert severity="warning" sx={{ mb: 2 }}>
            Please provide a clear reason so the employee can correct and resubmit.
          </Alert>
          <TextField
            label="Rejection Reason"
            required
            fullWidth
            multiline
            minRows={2}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRejectTarget(null)}>Cancel</Button>
          <Button
            variant="contained"
            color="error"
            disabled={rejectReason.trim().length < 2}
            onClick={() => void handleReject()}
          >
            Reject Entry
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
