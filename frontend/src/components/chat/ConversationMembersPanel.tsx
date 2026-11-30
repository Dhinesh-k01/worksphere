import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Avatar,
  Badge,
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
  IconButton,
  InputAdornment,
  List,
  ListItem,
  ListItemAvatar,
  ListItemButton,
  ListItemText,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ExitToAppOutlinedIcon from '@mui/icons-material/ExitToAppOutlined';
import PersonAddOutlinedIcon from '@mui/icons-material/PersonAddOutlined';
import PersonRemoveOutlinedIcon from '@mui/icons-material/PersonRemoveOutlined';
import SearchIcon from '@mui/icons-material/Search';
import { AxiosError } from 'axios';
import { LoadingButton } from '../common/LoadingButton';
import { StatusChip } from '../common/StatusChip';
import { useToast } from '../common/ToastProvider';
import { useSocketEvent } from '../../hooks/useSocketEvent';
import {
  chatService,
  ConversationMemberInfo,
  ConversationMembersResponse,
} from '../../services/chatService';
import { EligibleEmployee, projectService } from '../../services/projectService';

const errMsg = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

interface ConversationMembersPanelProps {
  conversationId: string;
  onClose?: () => void;
  onMembersLoaded?: (count: number) => void;
  onLeftGroup?: () => void;
}

export const ConversationMembersPanel = ({
  conversationId,
  onClose,
  onMembersLoaded,
  onLeftGroup,
}: ConversationMembersPanelProps) => {
  const { showSuccess, showError } = useToast();
  const [data, setData] = useState<ConversationMembersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [eligible, setEligible] = useState<EligibleEmployee[]>([]);
  const [loadingEligible, setLoadingEligible] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);

  const [removeTarget, setRemoveTarget] = useState<ConversationMemberInfo | null>(null);
  const [removing, setRemoving] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [readdingUserId, setReaddingUserId] = useState<string | null>(null);

  const loadMembers = useCallback(async () => {
    try {
      const res = await chatService.getConversationMembers(conversationId);
      setData(res);
      setError(null);
      onMembersLoaded?.(res.totalMembers);
    } catch (err) {
      setError(errMsg(err, 'Unable to load team members'));
    } finally {
      setLoading(false);
    }
  }, [conversationId, onMembersLoaded]);

  useEffect(() => {
    setLoading(true);
    void loadMembers();
  }, [loadMembers]);

  useSocketEvent<{ conversationId?: string }>('project:members:updated', () => {
    void loadMembers();
  });
  useSocketEvent<{ conversationId?: string }>('conversation:member:updated', () => {
    void loadMembers();
  });
  useSocketEvent<{ conversationId?: string }>('conversation:members:updated', (p) => {
    if (!p?.conversationId || p.conversationId === conversationId) void loadMembers();
  });
  useSocketEvent<{ conversationId?: string }>('conversation:member:left', (p) => {
    if (!p?.conversationId || p.conversationId === conversationId) void loadMembers();
  });
  useSocketEvent<{ conversationId?: string }>('conversation:member:added', (p) => {
    if (!p?.conversationId || p.conversationId === conversationId) void loadMembers();
  });
  useSocketEvent('task:updated', () => {
    if (data?.conversationType === 'task') void loadMembers();
  });
  useSocketEvent('task:assignment:changed', () => {
    if (data?.conversationType === 'task') void loadMembers();
  });
  useSocketEvent('task:member:added', () => {
    if (data?.conversationType === 'task') void loadMembers();
  });
  useSocketEvent('task:member:removed', () => {
    if (data?.conversationType === 'task') void loadMembers();
  });

  const loadEligible = useCallback(
    async (q: string) => {
      if (!data?.project?._id) return;
      setLoadingEligible(true);
      try {
        setEligible(await projectService.listEligibleMembers(data.project._id, q));
      } catch (err) {
        showError(errMsg(err, 'Failed to search employees'));
      } finally {
        setLoadingEligible(false);
      }
    },
    [data?.project?._id, showError]
  );

  useEffect(() => {
    if (!addOpen) return;
    const t = setTimeout(() => void loadEligible(search), 250);
    return () => clearTimeout(t);
  }, [addOpen, search, loadEligible]);

  const handleConfirmAdd = async () => {
    if (!data?.project?._id || selectedIds.length === 0) return;
    setAdding(true);
    try {
      await projectService.addMembers(data.project._id, selectedIds);
      showSuccess(`Added ${selectedIds.length} member(s) to project`);
      setAddOpen(false);
      setSelectedIds([]);
      setSearch('');
      await loadMembers();
    } catch (err) {
      showError(errMsg(err, 'Failed to add members'));
    } finally {
      setAdding(false);
    }
  };

  const handleConfirmRemove = async () => {
    if (!data?.project?._id || !removeTarget) return;
    setRemoving(true);
    try {
      await projectService.removeMember(data.project._id, removeTarget.employeeId);
      showSuccess(`Removed ${removeTarget.name} from project`);
      setRemoveTarget(null);
      await loadMembers();
    } catch (err) {
      showError(errMsg(err, 'Failed to remove member'));
    } finally {
      setRemoving(false);
    }
  };

  const handleConfirmLeave = async () => {
    setLeaving(true);
    try {
      await chatService.leaveConversation(conversationId);
      showSuccess('You have left the group conversation');
      setLeaveOpen(false);
      onLeftGroup?.();
    } catch (err) {
      showError(errMsg(err, 'Failed to leave group'));
    } finally {
      setLeaving(false);
    }
  };

  const handleReadd = async (userId: string, name: string) => {
    setReaddingUserId(userId);
    try {
      await chatService.readdChatMember(conversationId, userId);
      showSuccess(`${name} was added back to the group`);
      await loadMembers();
    } catch (err) {
      showError(errMsg(err, 'Failed to re-add member'));
    } finally {
      setReaddingUserId(null);
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%', bgcolor: 'background.paper' }}>
      <Stack
        direction="row"
        alignItems="center"
        justifyContent="space-between"
        sx={{ px: 2, py: 1.25, borderBottom: '1px solid', borderColor: 'divider' }}
      >
        <Typography variant="subtitle2" fontWeight={700}>
          {data?.conversationType === 'task' ? 'Task Participants' : 'Team Members'}
          {data ? ` (${data.totalMembers})` : ''}
        </Typography>
        <Stack direction="row" spacing={0.5} alignItems="center">
          {data?.conversationType === 'project' && data.canManageMembers && (
            <Tooltip title="Add project members">
              <Button
                size="small"
                variant="outlined"
                startIcon={<PersonAddOutlinedIcon fontSize="small" />}
                onClick={() => {
                  setSelectedIds([]);
                  setSearch('');
                  setAddOpen(true);
                }}
              >
                Add
              </Button>
            </Tooltip>
          )}
          {onClose && (
            <IconButton size="small" onClick={onClose} aria-label="Close members panel">
              <CloseIcon fontSize="small" />
            </IconButton>
          )}
        </Stack>
      </Stack>

      <Box sx={{ flex: 1, overflowY: 'auto' }}>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={24} />
          </Box>
        ) : error ? (
          <Alert severity="error" sx={{ m: 2 }}>
            {error}
          </Alert>
        ) : !data ? null : (
          <>
            <Box sx={{ px: 2, py: 1.5, bgcolor: '#F8FAFC', borderBottom: '1px solid', borderColor: 'divider' }}>
              {data.project && (
                <Typography variant="caption" color="text.secondary" fontWeight={600} display="block">
                  {data.project.name} ({data.project.code})
                </Typography>
              )}
              {data.conversationType === 'project' && data.project?.description && (
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                  {data.project.description}
                </Typography>
              )}
              {data.conversationType === 'task' && data.task && (
                <Box sx={{ mt: 0.5 }}>
                  <Typography variant="body2" fontWeight={600} sx={{ mb: 0.5 }}>
                    {data.task.title}
                  </Typography>
                  <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap>
                    <StatusChip status={data.task.status} />
                    <StatusChip status={data.task.priority} />
                  </Stack>
                </Box>
              )}
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1 }}>
                <Typography variant="caption" color="text.secondary">
                  Your role:
                </Typography>
                <Chip size="small" label={data.currentUserRole} variant="outlined" sx={{ height: 20, fontSize: 11 }} />
              </Stack>
            </Box>

            <List dense disablePadding>
              {data.members.map((m) => {
                const canRemoveThis =
                  data.conversationType === 'project' &&
                  data.canManageMembers &&
                  !m.isProjectManager &&
                  !m.isTeamLeader;

                return (
                  <ListItem
                    key={m.employeeId}
                    divider
                    secondaryAction={
                      canRemoveThis ? (
                        <Tooltip title="Remove from project">
                          <IconButton
                            edge="end"
                            size="small"
                            color="error"
                            aria-label={`Remove ${m.name}`}
                            onClick={() => setRemoveTarget(m)}
                          >
                            <PersonRemoveOutlinedIcon fontSize="small" />
                          </IconButton>
                        </Tooltip>
                      ) : undefined
                    }
                    sx={{ py: 1 }}
                  >
                    <ListItemAvatar sx={{ minWidth: 44 }}>
                      <Badge
                        overlap="circular"
                        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                        variant="dot"
                        sx={{
                          '& .MuiBadge-badge': {
                            bgcolor: m.isOnline ? '#22C55E' : '#94A3B8',
                            border: '2px solid #fff',
                            width: 10,
                            height: 10,
                            borderRadius: '50%',
                          },
                        }}
                      >
                        <Avatar src={m.profilePhotoUrl} sx={{ width: 34, height: 34, fontSize: 12 }}>
                          {m.initials}
                        </Avatar>
                      </Badge>
                    </ListItemAvatar>
                    <ListItemText
                      primary={
                        <Typography variant="body2" fontWeight={600} noWrap>
                          {m.name}
                        </Typography>
                      }
                      secondary={
                        <Box component="span" sx={{ display: 'block' }}>
                          <Typography variant="caption" color="text.secondary" display="block" noWrap>
                            {[m.designation, m.department].filter(Boolean).join(' · ') || m.employeeCode}
                          </Typography>
                          <Chip
                            size="small"
                            label={m.role}
                            color={
                              m.isProjectManager || m.isTaskManager
                                ? 'primary'
                                : m.isTeamLeader || m.isTaskAssigner
                                  ? 'secondary'
                                  : 'default'
                            }
                            variant={m.isProjectManager || m.isTeamLeader ? 'filled' : 'outlined'}
                            sx={{ height: 18, fontSize: 10, mt: 0.4 }}
                          />
                        </Box>
                      }
                    />
                  </ListItem>
                );
              })}
            </List>
            {data.conversationType === 'project' &&
              data.canManageMembers &&
              (data.formerMembers?.length ?? 0) > 0 && (
                <Box sx={{ px: 2, py: 1.5, borderTop: '1px solid', borderColor: 'divider', bgcolor: '#F8FAFC' }}>
                  <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" sx={{ mb: 1 }}>
                    FORMER GROUP MEMBERS ({data.formerMembers!.length})
                  </Typography>
                  <Stack spacing={1}>
                    {data.formerMembers!.map((fm) => (
                      <Stack
                        key={fm.employeeId}
                        direction="row"
                        alignItems="center"
                        justifyContent="space-between"
                        spacing={1}
                      >
                        <Box sx={{ minWidth: 0 }}>
                          <Typography variant="body2" noWrap>
                            {fm.name}
                          </Typography>
                          <Typography variant="caption" color="text.secondary" display="block">
                            {fm.membershipStatus === 'left' ? 'Left group' : 'Removed'}
                          </Typography>
                        </Box>
                        {fm.userId && (
                          <LoadingButton
                            size="small"
                            variant="outlined"
                            loading={readdingUserId === fm.userId}
                            onClick={() => void handleReadd(fm.userId!, fm.name)}
                          >
                            Re-add
                          </LoadingButton>
                        )}
                      </Stack>
                    ))}
                  </Stack>
                </Box>
              )}
          </>
        )}
      </Box>

      {data?.conversationType === 'project' && data.canLeaveGroup && (
        <Box sx={{ p: 1.5, borderTop: '1px solid', borderColor: 'divider' }}>
          <Button
            fullWidth
            color="error"
            variant="outlined"
            size="small"
            startIcon={<ExitToAppOutlinedIcon fontSize="small" />}
            onClick={() => setLeaveOpen(true)}
          >
            Leave Group
          </Button>
        </Box>
      )}

      {/* Add Project Members Dialog */}
      <Dialog open={addOpen} onClose={() => setAddOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Add Project Members</DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          <TextField
            size="small"
            fullWidth
            placeholder="Search by name, employee ID or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            sx={{ mb: 1.5, mt: 0.5 }}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" />
                </InputAdornment>
              ),
            }}
          />
          <Divider />
          <Box sx={{ maxHeight: 300, overflowY: 'auto' }}>
            {loadingEligible ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', py: 3 }}>
                <CircularProgress size={22} />
              </Box>
            ) : eligible.length === 0 ? (
              <Typography variant="body2" color="text.secondary" sx={{ py: 3, textAlign: 'center' }}>
                No matching employees available to add.
              </Typography>
            ) : (
              <List dense disablePadding>
                {eligible.map((emp) => {
                  const checked = selectedIds.includes(emp._id);
                  const initials = `${emp.firstName?.[0] ?? ''}${emp.lastName?.[0] ?? ''}`.toUpperCase();
                  return (
                    <ListItemButton key={emp._id} onClick={() => toggleSelect(emp._id)}>
                      <Checkbox edge="start" checked={checked} tabIndex={-1} disableRipple size="small" />
                      <ListItemAvatar sx={{ minWidth: 40 }}>
                        <Avatar src={emp.profilePhotoUrl} sx={{ width: 30, height: 30, fontSize: 11 }}>
                          {initials}
                        </Avatar>
                      </ListItemAvatar>
                      <ListItemText
                        primary={`${emp.firstName} ${emp.lastName} (${emp.employeeCode})`}
                        secondary={[emp.designation, emp.departmentId?.name, emp.email].filter(Boolean).join(' · ')}
                      />
                    </ListItemButton>
                  );
                })}
              </List>
            )}
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAddOpen(false)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            loading={adding}
            disabled={selectedIds.length === 0}
            onClick={handleConfirmAdd}
          >
            Add {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Remove Member Confirmation Dialog */}
      <Dialog open={Boolean(removeTarget)} onClose={() => setRemoveTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Remove Project Member</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            Are you sure you want to remove <strong>{removeTarget?.name}</strong> from this project?
          </Typography>
          <Alert severity="warning">
            Their access to this project and project chat will be revoked immediately. Previous messages will be preserved, and removal will be blocked if they still have active assigned tasks.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemoveTarget(null)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            color="error"
            loading={removing}
            onClick={handleConfirmRemove}
          >
            Remove Member
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Leave Group Confirmation Dialog */}
      <Dialog open={leaveOpen} onClose={() => setLeaveOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Leave {data?.project?.name ?? 'Group'}?</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1.5 }}>
            Are you sure you want to leave the <strong>{data?.project?.name ?? 'this'}</strong> group? You will no longer receive new messages from this conversation unless you are added again.
          </Typography>
          <Alert severity="info">
            Your project tasks and project assignments will not be affected.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLeaveOpen(false)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            color="error"
            loading={leaving}
            onClick={handleConfirmLeave}
          >
            Leave Group
          </LoadingButton>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
