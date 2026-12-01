import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Autocomplete,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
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
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import VideoCallOutlinedIcon from '@mui/icons-material/VideoCallOutlined';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AxiosError } from 'axios';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { ClientItem, clientService } from '../../services/clientService';
import { EmployeeItem, employeeService } from '../../services/employeeService';
import {
  MeetingItem,
  meetingService,
  MeetingStatus,
  MeetingType,
} from '../../services/meetingAndEventsService';
import { ProjectItem, projectService } from '../../services/projectService';

const MEETING_TYPE_OPTIONS: Array<{ value: MeetingType; label: string }> = [
  { value: 'standup', label: 'Daily Standup' },
  { value: 'sprint_planning', label: 'Sprint Planning' },
  { value: 'client_review', label: 'Client Review' },
  { value: 'one_on_one', label: '1-on-1' },
  { value: 'all_hands', label: 'All Hands' },
  { value: 'retrospective', label: 'Retrospective' },
  { value: 'other', label: 'Other' },
];

const MEETING_STATUS_OPTIONS: Array<{ value: MeetingStatus; label: string }> = [
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
  { value: 'rescheduled', label: 'Rescheduled' },
  { value: 'cancelled', label: 'Cancelled' },
];

const toLocalInput = (d: Date) => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const MeetingsPage = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = usePermission();
  const canManage = hasPermission('meeting.manage');

  const [meetings, setMeetings] = useState<MeetingItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);

  // Schedule / Edit dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [editingMeetingId, setEditingMeetingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [meetingType, setMeetingType] = useState<MeetingType>('standup');
  const [projectId, setProjectId] = useState('');
  const [clientId, setClientId] = useState('');
  const [selectedParticipantUserIds, setSelectedParticipantUserIds] = useState<string[]>([]);
  const [startTime, setStartTime] = useState(toLocalInput(new Date()));
  const [endTime, setEndTime] = useState(toLocalInput(new Date(Date.now() + 3600000)));
  const [locationOrLink, setLocationOrLink] = useState('');
  const [agenda, setAgenda] = useState('');
  const [saving, setSaving] = useState(false);

  // Detail dialog
  const [detail, setDetail] = useState<MeetingItem | null>(null);
  const [detailTab, setDetailTab] = useState(0);
  const [notes, setNotes] = useState('');
  const [actionTitle, setActionTitle] = useState('');
  const [editingActionId, setEditingActionId] = useState<string | null>(null);
  const [editingActionTitle, setEditingActionTitle] = useState('');

  const loadMeetings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await meetingService.list({
        page: page + 1,
        limit,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        meetingType: typeFilter || undefined,
      });
      setMeetings(res.items);
      setTotal(res.meta.totalItems);
    } catch {
      showError('Failed to load meetings');
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, statusFilter, typeFilter, showError]);

  useEffect(() => {
    void loadMeetings();
  }, [loadMeetings]);

  useEffect(() => {
    projectService
      .list({ page: 1, limit: 100 })
      .then((res) => setProjects(res.items))
      .catch(() => undefined);
    if (hasPermission('client.read')) {
      clientService
        .list({ page: 1, limit: 100 })
        .then((res) => setClients(res.items))
        .catch(() => undefined);
    }
    employeeService
      .list({ page: 1, limit: 100, employmentStatus: 'active' })
      .then((res) => setEmployees(res.items.filter((e) => Boolean(e.userId?._id))))
      .catch(() => undefined);
  }, [hasPermission]);

  const openCreateDialog = () => {
    setEditingMeetingId(null);
    setTitle('');
    setMeetingType('standup');
    setProjectId('');
    setClientId('');
    setStartTime(toLocalInput(new Date()));
    setEndTime(toLocalInput(new Date(Date.now() + 3600000)));
    setLocationOrLink('');
    setAgenda('');
    setSelectedParticipantUserIds([]);
    setCreateOpen(true);
  };

  const openEditDialog = (m: MeetingItem) => {
    setEditingMeetingId(m._id);
    setTitle(m.title);
    setMeetingType(m.meetingType);
    setProjectId(m.projectId?._id ?? '');
    setClientId(m.clientId?._id ?? '');
    setStartTime(toLocalInput(new Date(m.startTime)));
    setEndTime(toLocalInput(new Date(m.endTime)));
    setLocationOrLink(m.locationOrLink ?? '');
    setAgenda(m.agenda ?? '');
    setSelectedParticipantUserIds(
      (m.participants || []).map((p) => p.userId?._id).filter(Boolean)
    );
    setCreateOpen(true);
  };

  const handleCreate = async () => {
    if (title.trim().length < 2) {
      showError('Meeting title is required');
      return;
    }
    setSaving(true);
    try {
      if (editingMeetingId) {
        await meetingService.update(editingMeetingId, {
          title: title.trim(),
          meetingType,
          participantUserIds: selectedParticipantUserIds,
          startTime: new Date(startTime).toISOString(),
          endTime: new Date(endTime).toISOString(),
          locationOrLink: locationOrLink.trim(),
          agenda: agenda.trim(),
        });
        showSuccess('Meeting updated and history recorded');
      } else {
        await meetingService.create({
          title: title.trim(),
          meetingType,
          projectId: projectId || null,
          clientId: clientId || null,
          participantUserIds: selectedParticipantUserIds,
          startTime: new Date(startTime).toISOString(),
          endTime: new Date(endTime).toISOString(),
          locationOrLink: locationOrLink.trim(),
          agenda: agenda.trim(),
        });
        showSuccess('Meeting scheduled and participants notified');
      }
      setCreateOpen(false);
      setEditingMeetingId(null);
      setTitle('');
      setAgenda('');
      setLocationOrLink('');
      setSelectedParticipantUserIds([]);
      await loadMeetings();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to schedule meeting');
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (m: MeetingItem) => {
    try {
      const full = await meetingService.getById(m._id);
      setDetail(full);
      setDetailTab(0);
      setNotes(full.notes ?? '');
      setActionTitle('');
    } catch {
      showError('Failed to load meeting details');
    }
  };

  const handleStatusChange = async (nextStatus: MeetingStatus) => {
    if (!detail) return;
    try {
      const updated = await meetingService.update(detail._id, {
        status: nextStatus,
        notes: notes.trim(),
      });
      setDetail(updated);
      showSuccess(`Meeting marked as ${nextStatus}`);
      await loadMeetings();
    } catch {
      showError('Failed to update meeting');
    }
  };

  const handleSaveNotes = async () => {
    if (!detail) return;
    try {
      const updated = await meetingService.update(detail._id, { notes: notes.trim() });
      setDetail(updated);
      showSuccess('Meeting notes saved');
    } catch {
      showError('Failed to save notes');
    }
  };

  const handleAddActionItem = async () => {
    if (!detail || actionTitle.trim().length < 2) return;
    try {
      const updated = await meetingService.addActionItem(detail._id, {
        title: actionTitle.trim(),
      });
      setDetail(updated);
      setActionTitle('');
      showSuccess('Action item added');
    } catch {
      showError('Failed to add action item');
    }
  };

  const handleToggleActionItem = async (itemId: string, curStatus: string) => {
    if (!detail) return;
    const next = curStatus === 'completed' ? 'pending' : 'completed';
    try {
      const updated = await meetingService.updateActionItem(detail._id, itemId, next);
      setDetail(updated);
    } catch {
      showError('Failed to update action item');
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
            Meetings
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Schedule team and client meetings, track attendance, and manage notes & action items.
          </Typography>
        </Box>
        {canManage && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={openCreateDialog}>
            Schedule Meeting
          </Button>
        )}
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <DataTableToolbar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(0);
          }}
          searchPlaceholder="Search meeting title or agenda..."
          hasActiveFilters={Boolean(statusFilter || typeFilter)}
          onClearAll={() => {
            setSearch('');
            setStatusFilter('');
            setTypeFilter('');
            setPage(0);
          }}
        >
          <FilterSelect
            label="Status"
            value={statusFilter}
            onChange={(val) => {
              setStatusFilter(val);
              setPage(0);
            }}
            options={MEETING_STATUS_OPTIONS}
          />
          <FilterSelect
            label="Type"
            value={typeFilter}
            onChange={(val) => {
              setTypeFilter(val);
              setPage(0);
            }}
            options={MEETING_TYPE_OPTIONS}
          />
        </DataTableToolbar>

        {loading ? (
          <Box sx={{ p: 2.5 }}>
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} height={48} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : meetings.length === 0 ? (
          <EmptyState
            icon={<VideoCallOutlinedIcon />}
            title="No meetings scheduled"
            description="Schedule a meeting to coordinate with your team or clients."
          />
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Meeting</TableCell>
                    <TableCell>Type</TableCell>
                    <TableCell>Project / Client</TableCell>
                    <TableCell>Schedule</TableCell>
                    <TableCell>Action Items</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {meetings.map((m) => (
                    <TableRow key={m._id} hover>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {m.title}
                        </Typography>
                        {m.locationOrLink &&
                          (/^https?:\/\//i.test(m.locationOrLink) ? (
                            <Chip
                              component="a"
                              href={m.locationOrLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              clickable
                              size="small"
                              color="primary"
                              variant="outlined"
                              icon={<OpenInNewOutlinedIcon sx={{ fontSize: 14 }} />}
                              label="Join Meeting"
                              sx={{ mt: 0.5, height: 22, fontSize: 11.5 }}
                            />
                          ) : (
                            <Typography variant="caption" color="text.secondary" display="block">
                              {m.locationOrLink}
                            </Typography>
                          ))}
                      </TableCell>
                      <TableCell sx={{ textTransform: 'capitalize' }}>
                        {m.meetingType.replace(/_/g, ' ')}
                      </TableCell>
                      <TableCell>
                        {m.projectId ? `${m.projectId.name} (${m.projectId.code})` : '—'}
                        {m.clientId && (
                          <Typography variant="caption" display="block" color="text.secondary">
                            {m.clientId.companyName}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {new Date(m.startTime).toLocaleString()}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          variant="outlined"
                          label={`${m.actionItems.filter((a) => a.status === 'completed').length}/${m.actionItems.length}`}
                        />
                      </TableCell>
                      <TableCell>
                        <StatusChip status={m.status} />
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="View Details">
                            <IconButton size="small" onClick={() => void openDetail(m)}>
                              <VisibilityOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {canManage && (
                            <Tooltip title="Edit Meeting & Participants">
                              <IconButton size="small" onClick={() => openEditDialog(m)}>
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
      </Paper>

      {/* Schedule / Edit Meeting Dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingMeetingId ? 'Edit Meeting' : 'Schedule Meeting'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField
              label="Meeting Title"
              required
              fullWidth
              size="small"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                select
                label="Meeting Type"
                fullWidth
                size="small"
                value={meetingType}
                onChange={(e) => setMeetingType(e.target.value as MeetingType)}
              >
                {MEETING_TYPE_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                label="Location or Meeting Link"
                fullWidth
                size="small"
                value={locationOrLink}
                onChange={(e) => setLocationOrLink(e.target.value)}
              />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Start Time"
                type="datetime-local"
                fullWidth
                size="small"
                InputLabelProps={{ shrink: true }}
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
              <TextField
                label="End Time"
                type="datetime-local"
                fullWidth
                size="small"
                InputLabelProps={{ shrink: true }}
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                select
                label="Project (Optional)"
                fullWidth
                size="small"
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
              >
                <MenuItem value="">None</MenuItem>
                {projects.map((p) => (
                  <MenuItem key={p._id} value={p._id}>
                    {p.name}
                  </MenuItem>
                ))}
              </TextField>
              {clients.length > 0 && (
                <TextField
                  select
                  label="Client (Optional)"
                  fullWidth
                  size="small"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                >
                  <MenuItem value="">None</MenuItem>
                  {clients.map((c) => (
                    <MenuItem key={c._id} value={c._id}>
                      {c.companyName}
                    </MenuItem>
                  ))}
                </TextField>
              )}
            </Stack>
            <Autocomplete
              multiple
              size="small"
              options={employees}
              value={employees.filter((e) =>
                e.userId?._id ? selectedParticipantUserIds.includes(e.userId._id) : false
              )}
              onChange={(_, selected) =>
                setSelectedParticipantUserIds(
                  selected.map((e) => e.userId!._id).filter(Boolean)
                )
              }
              getOptionLabel={(e) => `${e.firstName} ${e.lastName} (${e.email})`}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label="Participants (Notified Automatically)"
                  placeholder="Select team members..."
                />
              )}
            />
            <TextField
              label="Agenda"
              multiline
              minRows={3}
              fullWidth
              size="small"
              value={agenda}
              onChange={(e) => setAgenda(e.target.value)}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)} disabled={saving}>
            Cancel
          </Button>
          <LoadingButton variant="contained" loading={saving} onClick={() => void handleCreate()}>
            {editingMeetingId ? 'Save Changes' : 'Schedule'}
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Meeting Detail Dialog */}
      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} maxWidth="md" fullWidth>
        {detail && (
          <>
            <DialogTitle>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Box>
                  <Typography variant="h6" fontWeight={700}>
                    {detail.title}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    {new Date(detail.startTime).toLocaleString()} →{' '}
                    {new Date(detail.endTime).toLocaleTimeString()}
                  </Typography>
                </Box>
                <StatusChip status={detail.status} />
              </Stack>
            </DialogTitle>
            <DialogContent dividers>
              <Tabs value={detailTab} onChange={(_e, v) => setDetailTab(v)} sx={{ mb: 2 }}>
                <Tab label="Overview" />
                <Tab label={`Notes & Action Items (${detail.actionItems.length})`} />
                <Tab label={`History (${detail.history?.length ?? 0})`} />
              </Tabs>

              {detailTab === 0 && (
                <Stack spacing={2}>
                  <Typography variant="body2">
                    <strong>Agenda:</strong> {detail.agenda || 'No agenda provided.'}
                  </Typography>
                  {detail.locationOrLink &&
                    (/^https?:\/\//i.test(detail.locationOrLink) ? (
                      <Alert
                        severity="info"
                        icon={<VideoCallOutlinedIcon />}
                        action={
                          <Button
                            color="primary"
                            variant="contained"
                            size="small"
                            endIcon={<OpenInNewOutlinedIcon fontSize="small" />}
                            href={detail.locationOrLink}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Join Meeting
                          </Button>
                        }
                      >
                        <strong>Meeting Link:</strong> {detail.locationOrLink}
                      </Alert>
                    ) : (
                      <Typography variant="body2">
                        <strong>Location:</strong> {detail.locationOrLink}
                      </Typography>
                    ))}
                  <Divider />
                  {canManage && detail.status !== 'completed' && detail.status !== 'cancelled' && (
                    <Stack direction="row" spacing={1}>
                      <Button
                        size="small"
                        variant="contained"
                        color="success"
                        onClick={() => void handleStatusChange('completed')}
                      >
                        Mark Completed
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        color="error"
                        onClick={() => void handleStatusChange('cancelled')}
                      >
                        Cancel Meeting
                      </Button>
                    </Stack>
                  )}
                </Stack>
              )}

              {detailTab === 1 && (
                <Stack spacing={2}>
                  <TextField
                    label="Meeting Notes"
                    multiline
                    minRows={3}
                    fullWidth
                    size="small"
                    disabled={!canManage}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                  {canManage && (
                    <Box>
                      <Button size="small" variant="outlined" onClick={() => void handleSaveNotes()}>
                        Save Notes
                      </Button>
                    </Box>
                  )}
                  <Divider />
                  <Typography variant="subtitle2" fontWeight={700}>
                    Action Items
                  </Typography>
                  {canManage && (
                    <Stack direction="row" spacing={1.5}>
                      <TextField
                        size="small"
                        label="New Action Item"
                        fullWidth
                        value={actionTitle}
                        onChange={(e) => setActionTitle(e.target.value)}
                      />
                      <Button
                        size="small"
                        variant="contained"
                        disabled={actionTitle.trim().length < 2}
                        onClick={() => void handleAddActionItem()}
                      >
                        Add
                      </Button>
                    </Stack>
                  )}
                  {detail.actionItems.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No action items recorded yet.
                    </Typography>
                  ) : (
                    detail.actionItems.map((ai) => (
                      <Paper key={ai._id} variant="outlined" sx={{ p: 1.25 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                          {editingActionId === ai._id ? (
                            <Stack direction="row" spacing={1} sx={{ flex: 1 }}>
                              <TextField
                                size="small"
                                fullWidth
                                value={editingActionTitle}
                                onChange={(e) => setEditingActionTitle(e.target.value)}
                              />
                              <Button
                                size="small"
                                variant="contained"
                                onClick={async () => {
                                  if (editingActionTitle.trim().length < 2) return;
                                  const updated = await meetingService.updateActionItem(
                                    detail._id,
                                    ai._id,
                                    { title: editingActionTitle.trim() }
                                  );
                                  setDetail(updated);
                                  setEditingActionId(null);
                                  showSuccess('Action item updated');
                                }}
                              >
                                Save
                              </Button>
                              <Button size="small" onClick={() => setEditingActionId(null)}>
                                Cancel
                              </Button>
                            </Stack>
                          ) : (
                            <Typography variant="body2" fontWeight={600}>
                              {ai.title}
                            </Typography>
                          )}
                          <Stack direction="row" spacing={0.5} alignItems="center">
                            <StatusChip status={ai.status} />
                            {canManage && editingActionId !== ai._id && (
                              <Tooltip title="Edit Action Item">
                                <IconButton
                                  size="small"
                                  onClick={() => {
                                    setEditingActionId(ai._id);
                                    setEditingActionTitle(ai.title);
                                  }}
                                >
                                  <EditOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {canManage && (
                              <Tooltip title="Toggle Complete">
                                <IconButton
                                  size="small"
                                  color={ai.status === 'completed' ? 'success' : 'default'}
                                  onClick={() => void handleToggleActionItem(ai._id, ai.status)}
                                >
                                  <CheckCircleOutlineIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Stack>
                        </Stack>
                      </Paper>
                    ))
                  )}
                </Stack>
              )}

              {detailTab === 2 && (
                <Stack spacing={1.5}>
                  {(!detail.history || detail.history.length === 0) ? (
                    <Typography variant="body2" color="text.secondary">
                      No history entries recorded yet.
                    </Typography>
                  ) : (
                    detail.history.map((h, idx) => (
                      <Paper key={h._id || idx} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Typography variant="body2" fontWeight={600} sx={{ textTransform: 'capitalize' }}>
                            {h.action.replace(/_/g, ' ')}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {new Date(h.actorAt).toLocaleString()}
                          </Typography>
                        </Stack>
                        {h.actorUserId && (
                          <Typography variant="caption" color="text.secondary" display="block">
                            By {h.actorUserId.firstName} {h.actorUserId.lastName}
                          </Typography>
                        )}
                        {h.note && (
                          <Typography variant="body2" sx={{ mt: 0.5 }}>
                            {h.note}
                          </Typography>
                        )}
                      </Paper>
                    ))
                  )}
                </Stack>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDetail(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
};
