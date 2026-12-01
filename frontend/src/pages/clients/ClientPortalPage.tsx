import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Grid,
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
  TableRow,
  Tabs,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import ConfirmationNumberOutlinedIcon from '@mui/icons-material/ConfirmationNumberOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import FolderSpecialOutlinedIcon from '@mui/icons-material/FolderSpecialOutlined';
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import SupportAgentOutlinedIcon from '@mui/icons-material/SupportAgentOutlined';
import { AxiosError } from 'axios';
import { EmptyState } from '../../components/common/EmptyState';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import {
  clientPortalService,
  PortalDocument,
  PortalOverview,
  PortalTicket,
} from '../../services/clientPortalService';
import { ClientItem, clientService } from '../../services/clientService';

export const ClientPortalPage = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = usePermission();
  const canManage = hasPermission('client_portal.manage');
  const canReadClients = hasPermission('client.read');
  const canViewDocs = hasPermission('client_portal.documents');
  const canUseTickets = hasPermission('client_portal.tickets');

  const [clients, setClients] = useState<ClientItem[]>([]);
  const [selectedClientId, setSelectedClientId] = useState('');
  const [overview, setOverview] = useState<PortalOverview | null>(null);
  const [documents, setDocuments] = useState<PortalDocument[]>([]);
  const [tickets, setTickets] = useState<PortalTicket[]>([]);
  const [tab, setTab] = useState<'projects' | 'documents' | 'tickets'>('projects');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Raise Ticket dialog
  const [ticketDialogOpen, setTicketDialogOpen] = useState(false);
  const [ticketProjectId, setTicketProjectId] = useState('');
  const [ticketCategory, setTicketCategory] = useState('support');
  const [ticketPriority, setTicketPriority] = useState('medium');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');
  const [creatingTicket, setCreatingTicket] = useState(false);

  // Ticket detail dialog
  const [activeTicket, setActiveTicket] = useState<PortalTicket | null>(null);
  const [commentBody, setCommentBody] = useState('');
  const [postingComment, setPostingComment] = useState(false);

  // Provision Client User dialog
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provEmail, setProvEmail] = useState('');
  const [provFirst, setProvFirst] = useState('');
  const [provLast, setProvLast] = useState('');
  const [provisioning, setProvisioning] = useState(false);

  useEffect(() => {
    if (!canManage && !canReadClients) return;
    clientService
      .list({ page: 1, limit: 100 })
      .then((res) => {
        setClients(res.items);
        if (res.items.length > 0 && !selectedClientId) {
          setSelectedClientId(res.items[0]._id);
        }
      })
      .catch(() => {
        /* client user without client.read */
      });
  }, [canManage, canReadClients, selectedClientId]);

  const loadPortalData = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const clientParam = selectedClientId || undefined;
      const [ovRes, docsRes, tktRes] = await Promise.all([
        clientPortalService.getOverview(clientParam),
        canViewDocs
          ? clientPortalService.listDocuments({ clientId: clientParam, page: 1, limit: 50 })
          : Promise.resolve({ items: [], meta: null }),
        canUseTickets
          ? clientPortalService.listTickets({ clientId: clientParam, page: 1, limit: 50 })
          : Promise.resolve({ items: [], meta: null }),
      ]);
      setOverview(ovRes);
      setDocuments(docsRes.items);
      setTickets(tktRes.items);
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Unable to load Client Portal'
          : 'Unable to load Client Portal';
      setErrorMsg(msg);
      setOverview(null);
    } finally {
      setLoading(false);
    }
  }, [selectedClientId, canViewDocs, canUseTickets]);

  useEffect(() => {
    void loadPortalData();
  }, [loadPortalData]);

  const handleDownload = async (doc: PortalDocument) => {
    try {
      const res = await clientPortalService.getDocumentDownloadUrl(
        doc._id,
        selectedClientId || undefined
      );
      window.open(res.downloadUrl, '_blank', 'noopener,noreferrer');
    } catch {
      showError('Failed to generate download link');
    }
  };

  const handleCreateTicket = async () => {
    if (ticketSubject.trim().length < 3 || ticketDescription.trim().length < 5) {
      showError('Please enter a subject and description');
      return;
    }
    setCreatingTicket(true);
    try {
      await clientPortalService.createTicket({
        clientId: selectedClientId || undefined,
        projectId: ticketProjectId || null,
        category: ticketCategory,
        priority: ticketPriority,
        subject: ticketSubject.trim(),
        description: ticketDescription.trim(),
      });
      showSuccess('Support ticket raised');
      setTicketDialogOpen(false);
      setTicketSubject('');
      setTicketDescription('');
      await loadPortalData();
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to create ticket'
          : 'Failed to create ticket';
      showError(msg);
    } finally {
      setCreatingTicket(false);
    }
  };

  const handlePostComment = async () => {
    if (!activeTicket || !commentBody.trim()) return;
    setPostingComment(true);
    try {
      const updated = await clientPortalService.addTicketComment(
        activeTicket._id,
        commentBody.trim(),
        selectedClientId || undefined
      );
      setActiveTicket(updated);
      setTickets((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
      setCommentBody('');
      showSuccess('Comment sent');
    } catch {
      showError('Failed to post comment');
    } finally {
      setPostingComment(false);
    }
  };

  const handleProvisionUser = async () => {
    if (!selectedClientId) {
      showError('Select a client first');
      return;
    }
    if (!provEmail.trim() || !provFirst.trim()) {
      showError('Email and first name are required');
      return;
    }
    setProvisioning(true);
    try {
      await clientPortalService.provisionUser({
        clientId: selectedClientId,
        email: provEmail.trim(),
        firstName: provFirst.trim(),
        lastName: provLast.trim() || undefined,
      });
      showSuccess(`Client portal invitation sent to ${provEmail.trim()}`);
      setProvisionOpen(false);
      setProvEmail('');
      setProvFirst('');
      setProvLast('');
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to provision client user'
          : 'Failed to provision client user';
      showError(msg);
    } finally {
      setProvisioning(false);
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
          <Typography variant="h4" fontWeight={700}>
            {overview?.client ? `${overview.client.companyName} — Client Portal` : 'Client Portal'}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Track project progress, milestones, shared deliverables, and support tickets.
          </Typography>
        </Box>

        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap">
          {clients.length > 0 && (
            <TextField
              select
              size="small"
              label="Preview Client"
              value={selectedClientId}
              onChange={(e) => setSelectedClientId(e.target.value)}
              sx={{ minWidth: 220 }}
            >
              {clients.map((c) => (
                <MenuItem key={c._id} value={c._id}>
                  {c.companyName}
                </MenuItem>
              ))}
            </TextField>
          )}
          {canManage && selectedClientId && (
            <Button
              variant="outlined"
              startIcon={<PersonAddOutlinedIcon />}
              onClick={() => setProvisionOpen(true)}
            >
              Grant Portal Access
            </Button>
          )}
          {canUseTickets && overview && (
            <Button
              variant="contained"
              startIcon={<AddOutlinedIcon />}
              onClick={() => setTicketDialogOpen(true)}
            >
              Raise Support Ticket
            </Button>
          )}
        </Stack>
      </Stack>

      {errorMsg && (
        <Alert severity="info" sx={{ mb: 3 }}>
          {errorMsg}
        </Alert>
      )}

      {loading ? (
        <Stack spacing={2}>
          <Skeleton variant="rounded" height={110} />
          <Skeleton variant="rounded" height={280} />
        </Stack>
      ) : !overview ? (
        <EmptyState
          icon={<SupportAgentOutlinedIcon fontSize="large" />}
          title="No client workspace selected"
          description="Select a client or contact your administrator to link your account."
        />
      ) : (
        <>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} sm={4}>
              <Card variant="outlined">
                <CardContent>
                  <Typography variant="caption" color="text.secondary">
                    Active Projects
                  </Typography>
                  <Typography variant="h4" fontWeight={700} sx={{ mt: 0.5 }}>
                    {overview.summary.activeProjects} / {overview.summary.totalProjects}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Card variant="outlined">
                <CardContent>
                  <Typography variant="caption" color="text.secondary">
                    Shared Documents
                  </Typography>
                  <Typography variant="h4" fontWeight={700} color="primary.main" sx={{ mt: 0.5 }}>
                    {overview.summary.sharedDocuments}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={4}>
              <Card variant="outlined">
                <CardContent>
                  <Typography variant="caption" color="text.secondary">
                    Open Support Tickets
                  </Typography>
                  <Typography variant="h4" fontWeight={700} color="warning.main" sx={{ mt: 0.5 }}>
                    {overview.summary.openTickets}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Paper variant="outlined" sx={{ p: 2 }}>
            <Tabs
              value={tab}
              onChange={(_, v) => setTab(v)}
              sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
            >
              <Tab label="Projects & Milestones" value="projects" />
              {canViewDocs && <Tab label="Shared Documents" value="documents" />}
              {canUseTickets && <Tab label="Support Tickets" value="tickets" />}
            </Tabs>

            {tab === 'projects' &&
              (overview.projects.length === 0 ? (
                <EmptyState
                  title="No projects available"
                  description="Projects assigned to your organization will appear here."
                />
              ) : (
                <Stack spacing={2}>
                  {overview.projects.map((project) => (
                    <Card key={project._id} variant="outlined">
                      <CardContent>
                        <Stack
                          direction={{ xs: 'column', sm: 'row' }}
                          justifyContent="space-between"
                          alignItems={{ xs: 'flex-start', sm: 'center' }}
                          spacing={1}
                        >
                          <Box>
                            <Typography variant="subtitle1" fontWeight={700}>
                              {project.code} — {project.name}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Start: {new Date(project.startDate).toLocaleDateString()}
                              {project.endDate
                                ? ` · Target End: ${new Date(project.endDate).toLocaleDateString()}`
                                : ''}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <StatusChip status={project.status} />
                            <Chip size="small" label={`${project.progress ?? 0}% complete`} />
                          </Stack>
                        </Stack>
                        <LinearProgress
                          variant="determinate"
                          value={project.progress ?? 0}
                          sx={{ my: 1.5, height: 8, borderRadius: 4 }}
                        />
                        {project.milestones.length > 0 && (
                          <Box sx={{ mt: 1.5 }}>
                            <Typography variant="caption" fontWeight={600} color="text.secondary">
                              CLIENT MILESTONES
                            </Typography>
                            <Stack spacing={0.75} sx={{ mt: 0.75 }}>
                              {project.milestones.map((m) => (
                                <Stack
                                  key={m._id}
                                  direction="row"
                                  justifyContent="space-between"
                                  alignItems="center"
                                  sx={{ py: 0.5, borderBottom: '1px dashed', borderColor: 'divider' }}
                                >
                                  <Typography variant="body2">{m.title}</Typography>
                                  <Stack direction="row" spacing={1} alignItems="center">
                                    <Typography variant="caption" color="text.secondary">
                                      Due {new Date(m.dueDate).toLocaleDateString()}
                                    </Typography>
                                    <StatusChip status={m.status} />
                                  </Stack>
                                </Stack>
                              ))}
                            </Stack>
                          </Box>
                        )}
                      </CardContent>
                    </Card>
                  ))}
                </Stack>
              ))}

            {tab === 'documents' &&
              (documents.length === 0 ? (
                <EmptyState
                  icon={<FolderSpecialOutlinedIcon fontSize="large" />}
                  title="No shared documents"
                  description="Deliverables shared with your organization will appear here."
                />
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Document</TableCell>
                        <TableCell>Project</TableCell>
                        <TableCell>Version</TableCell>
                        <TableCell>Updated</TableCell>
                        <TableCell align="right">Download</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {documents.map((doc) => (
                        <TableRow key={doc._id} hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {doc.name}
                            </Typography>
                            {doc.description && (
                              <Typography variant="caption" color="text.secondary">
                                {doc.description}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            {doc.projectId ? `${doc.projectId.code} - ${doc.projectId.name}` : '—'}
                          </TableCell>
                          <TableCell>v{doc.currentVersion}</TableCell>
                          <TableCell>{new Date(doc.updatedAt).toLocaleDateString()}</TableCell>
                          <TableCell align="right">
                            <Tooltip title="Download">
                              <IconButton size="small" onClick={() => void handleDownload(doc)}>
                                <DownloadOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ))}

            {tab === 'tickets' &&
              (tickets.length === 0 ? (
                <EmptyState
                  icon={<ConfirmationNumberOutlinedIcon fontSize="large" />}
                  title="No support tickets"
                  description="Raise a support ticket to collaborate with the delivery team."
                />
              ) : (
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Ticket</TableCell>
                        <TableCell>Project</TableCell>
                        <TableCell>Priority</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Updated</TableCell>
                        <TableCell align="right">Details</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {tickets.map((t) => (
                        <TableRow key={t._id} hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {t.ticketId} — {t.subject}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {t.projectId ? `${t.projectId.code} - ${t.projectId.name}` : 'General'}
                          </TableCell>
                          <TableCell>
                            <StatusChip status={t.priority} />
                          </TableCell>
                          <TableCell>
                            <StatusChip status={t.status} />
                          </TableCell>
                          <TableCell>{new Date(t.updatedAt).toLocaleDateString()}</TableCell>
                          <TableCell align="right">
                            <Button size="small" onClick={() => setActiveTicket(t)}>
                              Open
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              ))}
          </Paper>
        </>
      )}

      {/* Raise Ticket Dialog */}
      <Dialog
        open={ticketDialogOpen}
        onClose={() => setTicketDialogOpen(false)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Raise Support Ticket</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <TextField
              select
              label="Project (Optional)"
              value={ticketProjectId}
              onChange={(e) => setTicketProjectId(e.target.value)}
              fullWidth
            >
              <MenuItem value="">General Support</MenuItem>
              {overview?.projects.map((p) => (
                <MenuItem key={p._id} value={p._id}>
                  {p.code} - {p.name}
                </MenuItem>
              ))}
            </TextField>
            <Stack direction="row" spacing={2}>
              <TextField
                select
                label="Category"
                value={ticketCategory}
                onChange={(e) => setTicketCategory(e.target.value)}
                fullWidth
              >
                <MenuItem value="support">Support</MenuItem>
                <MenuItem value="bug">Bug</MenuItem>
                <MenuItem value="feature_request">Feature Request</MenuItem>
                <MenuItem value="access">Access</MenuItem>
                <MenuItem value="billing">Billing</MenuItem>
                <MenuItem value="general">General</MenuItem>
              </TextField>
              <TextField
                select
                label="Priority"
                value={ticketPriority}
                onChange={(e) => setTicketPriority(e.target.value)}
                fullWidth
              >
                <MenuItem value="low">Low</MenuItem>
                <MenuItem value="medium">Medium</MenuItem>
                <MenuItem value="high">High</MenuItem>
                <MenuItem value="urgent">Urgent</MenuItem>
              </TextField>
            </Stack>
            <TextField
              label="Subject"
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              fullWidth
            />
            <TextField
              label="Description"
              value={ticketDescription}
              onChange={(e) => setTicketDescription(e.target.value)}
              multiline
              rows={4}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTicketDialogOpen(false)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            loading={creatingTicket}
            onClick={handleCreateTicket}
          >
            Submit Ticket
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Ticket Detail & Public Comments Dialog */}
      <Dialog
        open={Boolean(activeTicket)}
        onClose={() => setActiveTicket(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>
          {activeTicket?.ticketId} — {activeTicket?.subject}
        </DialogTitle>
        <DialogContent dividers>
          {activeTicket && (
            <Stack spacing={2}>
              <Stack direction="row" spacing={1}>
                <StatusChip status={activeTicket.status} />
                <StatusChip status={activeTicket.priority} />
              </Stack>
              <Typography variant="body2">{activeTicket.description}</Typography>
              {activeTicket.resolutionDetails && (
                <Alert severity="success">
                  <strong>Resolution:</strong> {activeTicket.resolutionDetails}
                </Alert>
              )}
              <Divider />
              <Typography variant="subtitle2" fontWeight={700}>
                Comments ({activeTicket.comments.length})
              </Typography>
              <Stack spacing={1.5}>
                {activeTicket.comments.map((c, idx) => (
                  <Box key={c._id || idx} sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="caption" fontWeight={600}>
                        {c.authorUserId
                          ? `${c.authorUserId.firstName} ${c.authorUserId.lastName}`
                          : 'User'}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(c.createdAt).toLocaleString()}
                      </Typography>
                    </Stack>
                    <Typography variant="body2" sx={{ mt: 0.5 }}>
                      {c.body}
                    </Typography>
                  </Box>
                ))}
              </Stack>
              <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
                <TextField
                  size="small"
                  label="Add a comment"
                  value={commentBody}
                  onChange={(e) => setCommentBody(e.target.value)}
                  fullWidth
                />
                <LoadingButton
                  variant="contained"
                  loading={postingComment}
                  onClick={handlePostComment}
                >
                  Send
                </LoadingButton>
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActiveTicket(null)}>Close</Button>
        </DialogActions>
      </Dialog>

      {/* Provision Client User dialog */}
      <Dialog open={provisionOpen} onClose={() => setProvisionOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Invite Client Portal User</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <Alert severity="info">
              An invitation email with a single-use activation link will be sent to the client contact.
            </Alert>
            <TextField
              label="Client Contact Email"
              type="email"
              value={provEmail}
              onChange={(e) => setProvEmail(e.target.value)}
              fullWidth
            />
            <TextField
              label="First Name"
              value={provFirst}
              onChange={(e) => setProvFirst(e.target.value)}
              fullWidth
            />
            <TextField
              label="Last Name (Optional)"
              value={provLast}
              onChange={(e) => setProvLast(e.target.value)}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setProvisionOpen(false)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            loading={provisioning}
            onClick={handleProvisionUser}
          >
            Send Invitation
          </LoadingButton>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
