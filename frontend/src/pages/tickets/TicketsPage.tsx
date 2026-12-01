import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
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
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import PriorityHighIcon from '@mui/icons-material/PriorityHigh';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import { AxiosError } from 'axios';
import { AppDatePicker } from '../../components/common/AppDatePicker';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { ClientItem, clientService } from '../../services/clientService';
import { EmployeeItem, employeeService } from '../../services/employeeService';
import { ProjectItem, projectService } from '../../services/projectService';
import {
  TicketCategory,
  TicketItem,
  TicketPriority,
  ticketService,
  TicketStatus,
  TicketView,
} from '../../services/ticketService';

const CATEGORY_OPTIONS: Array<{ value: TicketCategory; label: string }> = [
  { value: 'support', label: 'Support' },
  { value: 'bug', label: 'Bug' },
  { value: 'feature', label: 'Feature Request' },
  { value: 'access', label: 'Access' },
  { value: 'billing', label: 'Billing' },
  { value: 'infrastructure', label: 'Infrastructure' },
  { value: 'other', label: 'Other' },
];

const PRIORITY_OPTIONS: Array<{ value: TicketPriority; label: string }> = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const STATUS_OPTIONS: Array<{ value: TicketStatus; label: string }> = [
  { value: 'open', label: 'Open' },
  { value: 'assigned', label: 'Assigned' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'waiting_for_response', label: 'Waiting for Response' },
  { value: 'on_hold', label: 'On Hold' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'closed', label: 'Closed' },
  { value: 'reopened', label: 'Reopened' },
];

const isOverdue = (t: TicketItem) => {
  if (t.status === 'resolved' || t.status === 'closed') return false;
  const now = Date.now();
  if (t.slaDueAt && new Date(t.slaDueAt).getTime() < now) return true;
  if (t.dueDate && new Date(t.dueDate).getTime() < now) return true;
  return false;
};

export const TicketsPage = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = usePermission();
  const [searchParams, setSearchParams] = useSearchParams();
  const canCreate = hasPermission('ticket.create');
  const canUpdate = hasPermission('ticket.update');
  const canAssign = hasPermission('ticket.assign');
  const canInternalNotes = hasPermission('ticket.internal_notes');

  const [view, setView] = useState<TicketView>(() => {
    const v = searchParams.get('view') as TicketView | null;
    return v && ['my', 'assigned', 'project', 'client', 'overdue', 'resolved', 'all'].includes(v)
      ? v
      : 'my';
  });
  const [tickets, setTickets] = useState<TicketItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? '');
  const [priorityFilter, setPriorityFilter] = useState(() => searchParams.get('priority') ?? '');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const next = new URLSearchParams();
    if (view !== 'my') next.set('view', view);
    if (search) next.set('search', search);
    if (statusFilter) next.set('status', statusFilter);
    if (priorityFilter) next.set('priority', priorityFilter);
    setSearchParams(next, { replace: true });
  }, [view, search, statusFilter, priorityFilter, setSearchParams]);

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [clients, setClients] = useState<ClientItem[]>([]);
  const [employees, setEmployees] = useState<EmployeeItem[]>([]);

  // Create Ticket dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<TicketCategory>('support');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [projectId, setProjectId] = useState('');
  const [clientId, setClientId] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [creating, setCreating] = useState(false);

  // Detail dialog
  const [detail, setDetail] = useState<TicketItem | null>(null);
  const [detailTab, setDetailTab] = useState(0);
  const [newStatus, setNewStatus] = useState<TicketStatus>('open');
  const [newPriority, setNewPriority] = useState<TicketPriority>('medium');
  const [resolutionDetails, setResolutionDetails] = useState('');
  const [assigneeId, setAssigneeId] = useState('');
  const [commentBody, setCommentBody] = useState('');
  const [commentInternal, setCommentInternal] = useState(false);
  const [escalateReason, setEscalateReason] = useState('');
  const [savingDetail, setSavingDetail] = useState(false);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ticketService.list({
        page: page + 1,
        limit,
        view,
        search: search.trim() || undefined,
        status: statusFilter || undefined,
        priority: priorityFilter || undefined,
      });
      setTickets(res.items);
      setTotal(res.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to load tickets');
    } finally {
      setLoading(false);
    }
  }, [page, limit, view, search, statusFilter, priorityFilter, showError]);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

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
    if (canAssign && hasPermission('employee.read')) {
      employeeService
        .list({ page: 1, limit: 100, employmentStatus: 'active' })
        .then((res) => setEmployees(res.items))
        .catch(() => undefined);
    }
  }, [hasPermission, canAssign]);

  const handleCreate = async () => {
    if (subject.trim().length < 3 || description.trim().length < 5) {
      showError('Subject and description are required');
      return;
    }
    setCreating(true);
    try {
      await ticketService.create({
        subject: subject.trim(),
        description: description.trim(),
        category,
        priority,
        projectId: projectId || null,
        clientId: clientId || null,
        dueDate: dueDate || null,
      });
      showSuccess('Ticket created');
      setCreateOpen(false);
      setSubject('');
      setDescription('');
      setProjectId('');
      setClientId('');
      setDueDate('');
      await loadTickets();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to create ticket');
    } finally {
      setCreating(false);
    }
  };

  const openDetail = async (t: TicketItem) => {
    try {
      const full = await ticketService.getById(t._id);
      setDetail(full);
      setDetailTab(0);
      setNewStatus(full.status);
      setNewPriority(full.priority);
      setResolutionDetails(full.resolutionDetails ?? '');
      setAssigneeId(full.assignedEmployeeId?._id ?? '');
      setCommentBody('');
      setCommentInternal(false);
      setEscalateReason('');
    } catch {
      showError('Failed to load ticket details');
    }
  };

  const handleUpdateTicket = async () => {
    if (!detail) return;
    setSavingDetail(true);
    try {
      const updated = await ticketService.update(detail._id, {
        status: newStatus,
        priority: newPriority,
        resolutionDetails: resolutionDetails.trim() || undefined,
      });
      setDetail(updated);
      showSuccess('Ticket updated');
      await loadTickets();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to update ticket');
    } finally {
      setSavingDetail(false);
    }
  };

  const handleAssign = async () => {
    if (!detail) return;
    setSavingDetail(true);
    try {
      const updated = await ticketService.assign(detail._id, {
        assignedEmployeeId: assigneeId || null,
      });
      setDetail(updated);
      setNewStatus(updated.status);
      showSuccess('Ticket assignment updated');
      await loadTickets();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to assign ticket');
    } finally {
      setSavingDetail(false);
    }
  };

  const handleEscalate = async () => {
    if (!detail || escalateReason.trim().length < 3) return;
    setSavingDetail(true);
    try {
      const updated = await ticketService.escalate(detail._id, escalateReason.trim());
      setDetail(updated);
      setNewPriority(updated.priority);
      setEscalateReason('');
      showSuccess('Ticket escalated to Critical');
      await loadTickets();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to escalate ticket');
    } finally {
      setSavingDetail(false);
    }
  };

  const handleAddComment = async () => {
    if (!detail || !commentBody.trim()) return;
    setSavingDetail(true);
    try {
      const updated = await ticketService.addComment(detail._id, {
        body: commentBody.trim(),
        isInternal: commentInternal,
      });
      setDetail(updated);
      setCommentBody('');
      showSuccess('Comment posted');
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to post comment');
    } finally {
      setSavingDetail(false);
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
            Ticketing System
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Track support issues, client requests, SLA targets, escalations, and resolutions.
          </Typography>
        </Box>
        {canCreate && (
          <Button variant="contained" startIcon={<AddIcon />} onClick={() => setCreateOpen(true)}>
            Raise Ticket
          </Button>
        )}
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <Tabs
          value={view}
          onChange={(_e, v) => {
            setView(v as TicketView);
            setPage(0);
          }}
          variant="scrollable"
          scrollButtons="auto"
          sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}
        >
          <Tab value="my" label="My Tickets" />
          <Tab value="assigned" label="Assigned to Me" />
          <Tab value="project" label="Project Tickets" />
          <Tab value="client" label="Client Tickets" />
          <Tab value="overdue" label="Overdue / SLA" />
          <Tab value="resolved" label="Resolved" />
          {canAssign && <Tab value="all" label="All Tickets" />}
        </Tabs>

        <DataTableToolbar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(0);
          }}
          searchPlaceholder="Search ticket ID, subject, description..."
          hasActiveFilters={Boolean(statusFilter || priorityFilter)}
          onClearAll={() => {
            setSearch('');
            setStatusFilter('');
            setPriorityFilter('');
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
            options={STATUS_OPTIONS}
          />
          <FilterSelect
            label="Priority"
            value={priorityFilter}
            onChange={(val) => {
              setPriorityFilter(val);
              setPage(0);
            }}
            options={PRIORITY_OPTIONS}
          />
        </DataTableToolbar>

        {loading ? (
          <Box sx={{ p: 2.5 }}>
            {Array.from({ length: 5 }).map((_, idx) => (
              <Skeleton key={idx} height={48} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : tickets.length === 0 ? (
          <EmptyState
            icon={<ConfirmationNumberOutlinedIcon />}
            title="No tickets in this view"
            description="Raise a new ticket or switch tabs to view other ticket queues."
          />
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Ticket ID</TableCell>
                    <TableCell>Subject</TableCell>
                    <TableCell>Project / Client</TableCell>
                    <TableCell>Priority</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell>SLA / Due</TableCell>
                    <TableCell>Assignee</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {tickets.map((t) => {
                    const overdue = isOverdue(t);
                    return (
                      <TableRow key={t._id} hover>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} alignItems="center">
                            <Chip size="small" label={t.ticketId} variant="outlined" />
                            {t.escalated && (
                              <Chip size="small" color="error" icon={<PriorityHighIcon />} label="Esc" />
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>
                            {t.subject}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'capitalize' }}>
                            {t.category}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2">
                            {t.projectId ? `${t.projectId.name} (${t.projectId.code})` : '—'}
                          </Typography>
                          {t.clientId && (
                            <Typography variant="caption" color="text.secondary">
                              {t.clientId.companyName}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusChip status={t.priority} />
                        </TableCell>
                        <TableCell>
                          <StatusChip status={t.status} />
                        </TableCell>
                        <TableCell>
                          {overdue ? (
                            <Chip size="small" color="error" label="SLA Overdue" />
                          ) : t.slaDueAt ? (
                            <Typography variant="caption" color="text.secondary">
                              {new Date(t.slaDueAt).toLocaleString()}
                            </Typography>
                          ) : (
                            '—'
                          )}
                        </TableCell>
                        <TableCell>
                          {t.assignedEmployeeId
                            ? `${t.assignedEmployeeId.firstName} ${t.assignedEmployeeId.lastName}`
                            : 'Unassigned'}
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            startIcon={<VisibilityOutlinedIcon fontSize="small" />}
                            onClick={() => void openDetail(t)}
                          >
                            View
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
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

      {/* Create Ticket Dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Raise New Ticket</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField
              label="Subject"
              required
              fullWidth
              size="small"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
            />
            <TextField
              label="Description"
              required
              multiline
              minRows={3}
              fullWidth
              size="small"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                select
                label="Category"
                fullWidth
                size="small"
                value={category}
                onChange={(e) => setCategory(e.target.value as TicketCategory)}
              >
                {CATEGORY_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                label="Priority"
                fullWidth
                size="small"
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
              >
                {PRIORITY_OPTIONS.map((o) => (
                  <MenuItem key={o.value} value={o.value}>
                    {o.label}
                  </MenuItem>
                ))}
              </TextField>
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
                    {p.name} ({p.code})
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
            <AppDatePicker label="Due Date (Optional)" value={dueDate} onChange={setDueDate} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)} disabled={creating}>
            Cancel
          </Button>
          <LoadingButton variant="contained" loading={creating} onClick={() => void handleCreate()}>
            Submit Ticket
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Ticket Detail Dialog */}
      <Dialog open={Boolean(detail)} onClose={() => setDetail(null)} maxWidth="md" fullWidth>
        {detail && (
          <>
            <DialogTitle>
              <Stack direction="row" justifyContent="space-between" alignItems="center">
                <Box>
                  <Typography variant="h6" fontWeight={700}>
                    {detail.ticketId}: {detail.subject}
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Raised {new Date(detail.createdAt).toLocaleString()} · Reopened {detail.reopenCount}x
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1}>
                  <StatusChip status={detail.priority} />
                  <StatusChip status={detail.status} />
                </Stack>
              </Stack>
            </DialogTitle>
            <DialogContent dividers>
              <Tabs value={detailTab} onChange={(_e, v) => setDetailTab(v)} sx={{ mb: 2 }}>
                <Tab label="Details & Workflow" />
                <Tab label={`Comments (${detail.comments.length})`} />
                <Tab label={`History (${detail.history.length})`} />
              </Tabs>

              {detailTab === 0 && (
                <Stack spacing={2}>
                  {detail.escalated && (
                    <Alert severity="error">
                      <strong>Escalated:</strong> {detail.escalationReason}
                    </Alert>
                  )}
                  <Typography variant="body2">{detail.description}</Typography>
                  <Divider />
                  {canUpdate && (
                    <Stack spacing={1.5}>
                      <Typography variant="subtitle2" fontWeight={700}>
                        Update Status & Resolution
                      </Typography>
                      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <TextField
                          select
                          size="small"
                          label="Status"
                          fullWidth
                          value={newStatus}
                          onChange={(e) => setNewStatus(e.target.value as TicketStatus)}
                        >
                          {STATUS_OPTIONS.map((o) => (
                            <MenuItem key={o.value} value={o.value}>
                              {o.label}
                            </MenuItem>
                          ))}
                        </TextField>
                        <TextField
                          select
                          size="small"
                          label="Priority"
                          fullWidth
                          value={newPriority}
                          onChange={(e) => setNewPriority(e.target.value as TicketPriority)}
                        >
                          {PRIORITY_OPTIONS.map((o) => (
                            <MenuItem key={o.value} value={o.value}>
                              {o.label}
                            </MenuItem>
                          ))}
                        </TextField>
                      </Stack>
                      <TextField
                        size="small"
                        label="Resolution Details / Status Note"
                        multiline
                        minRows={2}
                        value={resolutionDetails}
                        onChange={(e) => setResolutionDetails(e.target.value)}
                      />
                      <Box>
                        <LoadingButton
                          size="small"
                          variant="contained"
                          loading={savingDetail}
                          onClick={() => void handleUpdateTicket()}
                        >
                          Save Status Update
                        </LoadingButton>
                      </Box>
                    </Stack>
                  )}

                  {canAssign && (
                    <>
                      <Divider />
                      <Stack spacing={1.5}>
                        <Typography variant="subtitle2" fontWeight={700}>
                          Assignment & Escalation
                        </Typography>
                        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems="center">
                          <TextField
                            select
                            size="small"
                            label="Assign Employee"
                            fullWidth
                            value={assigneeId}
                            onChange={(e) => setAssigneeId(e.target.value)}
                          >
                            <MenuItem value="">Unassigned</MenuItem>
                            {employees.map((emp) => (
                              <MenuItem key={emp._id} value={emp._id}>
                                {emp.firstName} {emp.lastName} ({emp.employeeCode})
                              </MenuItem>
                            ))}
                          </TextField>
                          <LoadingButton
                            size="small"
                            variant="outlined"
                            loading={savingDetail}
                            onClick={() => void handleAssign()}
                            sx={{ whiteSpace: 'nowrap' }}
                          >
                            Save Assignee
                          </LoadingButton>
                        </Stack>
                        {!detail.escalated && (
                          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} alignItems="center">
                            <TextField
                              size="small"
                              label="Escalation Reason"
                              fullWidth
                              value={escalateReason}
                              onChange={(e) => setEscalateReason(e.target.value)}
                            />
                            <LoadingButton
                              size="small"
                              color="error"
                              variant="outlined"
                              loading={savingDetail}
                              disabled={escalateReason.trim().length < 3}
                              onClick={() => void handleEscalate()}
                              sx={{ whiteSpace: 'nowrap' }}
                            >
                              Escalate Ticket
                            </LoadingButton>
                          </Stack>
                        )}
                      </Stack>
                    </>
                  )}
                </Stack>
              )}

              {detailTab === 1 && (
                <Stack spacing={2}>
                  <Paper variant="outlined" sx={{ p: 2, bgcolor: '#F8FAFC' }}>
                    <Stack spacing={1.5}>
                      <TextField
                        size="small"
                        label="Add a comment or response"
                        multiline
                        minRows={2}
                        fullWidth
                        value={commentBody}
                        onChange={(e) => setCommentBody(e.target.value)}
                      />
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        {canInternalNotes ? (
                          <FormControlLabel
                            control={
                              <Checkbox
                                checked={commentInternal}
                                onChange={(e) => setCommentInternal(e.target.checked)}
                              />
                            }
                            label="Internal Note (Staff Only)"
                          />
                        ) : (
                          <Box />
                        )}
                        <LoadingButton
                          size="small"
                          variant="contained"
                          loading={savingDetail}
                          disabled={!commentBody.trim()}
                          onClick={() => void handleAddComment()}
                        >
                          Post Comment
                        </LoadingButton>
                      </Stack>
                    </Stack>
                  </Paper>
                  {detail.comments.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                      No comments yet.
                    </Typography>
                  ) : (
                    detail.comments.map((c, idx) => (
                      <Paper
                        key={c._id || idx}
                        variant="outlined"
                        sx={{ p: 1.5, bgcolor: c.isInternal ? '#FFFBEB' : 'background.paper' }}
                      >
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Typography variant="body2" fontWeight={600}>
                              {c.authorUserId
                                ? `${c.authorUserId.firstName} ${c.authorUserId.lastName}`
                                : 'User'}
                            </Typography>
                            {c.isInternal && (
                              <Chip size="small" color="warning" label="Internal Staff Note" />
                            )}
                          </Stack>
                          <Typography variant="caption" color="text.secondary">
                            {new Date(c.createdAt).toLocaleString()}
                          </Typography>
                        </Stack>
                        <Typography variant="body2" sx={{ mt: 0.75 }}>
                          {c.body}
                        </Typography>
                      </Paper>
                    ))
                  )}
                </Stack>
              )}

              {detailTab === 2 && (
                <Stack spacing={1}>
                  {detail.history.map((h, idx) => (
                    <Paper key={h._id || idx} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack direction="row" justifyContent="space-between">
                        <Typography variant="body2" fontWeight={600} sx={{ textTransform: 'capitalize' }}>
                          {h.action.replace(/_/g, ' ')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(h.actorAt).toLocaleString()}
                        </Typography>
                      </Stack>
                      {(h.fromStatus || h.toStatus) && (
                        <Typography variant="caption" display="block">
                          Status: {h.fromStatus ?? '—'} → {h.toStatus ?? '—'}
                        </Typography>
                      )}
                      {h.note && (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                          {h.note}
                        </Typography>
                      )}
                    </Paper>
                  ))}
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
