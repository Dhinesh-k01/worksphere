import { useCallback, useEffect, useMemo, useState } from 'react';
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
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { AxiosError } from 'axios';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { LoadingButton } from '../../components/common/LoadingButton';
import { useToast } from '../../components/common/ToastProvider';
import {
  PermissionItem,
  RoleItem,
  roleService,
  UserListItem,
} from '../../services/roleService';

const AVAILABLE_MENU_KEYS = [
  'dashboard',
  'employees',
  'departments',
  'projects',
  'tasks',
  'attendance',
  'leave',
  'analytics',
  'roles',
  'audit',
];

export const RolesPage = () => {
  const { showSuccess, showError, showWarning } = useToast();
  const [tab, setTab] = useState(0);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);
  const [roles, setRoles] = useState<RoleItem[]>([]);
  const [permissions, setPermissions] = useState<PermissionItem[]>([]);
  const [loadingRoles, setLoadingRoles] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Role modal state
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<RoleItem | null>(null);
  const [roleName, setRoleName] = useState('');
  const [roleSlug, setRoleSlug] = useState('');
  const [roleDescription, setRoleDescription] = useState('');
  const [selectedPermIds, setSelectedPermIds] = useState<string[]>([]);
  const [selectedMenuKeys, setSelectedMenuKeys] = useState<string[]>(['dashboard']);
  const [savingRole, setSavingRole] = useState(false);
  const [roleFormError, setRoleFormError] = useState<string | null>(null);

  // Users tab state
  const [users, setUsers] = useState<UserListItem[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(0);
  const [usersRowsPerPage, setUsersRowsPerPage] = useState(10);
  const [usersSearch, setUsersSearch] = useState('');
  const [usersRoleFilter, setUsersRoleFilter] = useState('');
  const [usersStatusFilter, setUsersStatusFilter] = useState('');
  const [loadingUsers, setLoadingUsers] = useState(false);

  // Assign user roles modal
  const [assignUser, setAssignUser] = useState<UserListItem | null>(null);
  const [assignRoleIds, setAssignRoleIds] = useState<string[]>([]);
  const [savingUserRoles, setSavingUserRoles] = useState(false);

  const loadRolesAndPerms = useCallback(async () => {
    setLoadingRoles(true);
    setError(null);
    try {
      const [rolesData, permsData] = await Promise.all([
        roleService.listRoles(),
        roleService.listAllPermissions(),
      ]);
      setRoles(rolesData);
      setPermissions(permsData);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      setError(axiosErr.response?.data?.message || 'Failed to load roles');
    } finally {
      setLoadingRoles(false);
    }
  }, []);

  const loadUsers = useCallback(async () => {
    setLoadingUsers(true);
    try {
      const result = await roleService.listUsers({
        page: usersPage + 1,
        limit: usersRowsPerPage,
        search: usersSearch.trim() || undefined,
        roleId: usersRoleFilter || undefined,
        isActive: (usersStatusFilter as 'true' | 'false' | '') || undefined,
      });
      setUsers(result.items);
      setUsersTotal(result.meta.totalItems);
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      setError(axiosErr.response?.data?.message || 'Failed to load users');
    } finally {
      setLoadingUsers(false);
    }
  }, [usersPage, usersRowsPerPage, usersSearch, usersRoleFilter, usersStatusFilter]);

  useEffect(() => {
    void loadRolesAndPerms();
  }, [loadRolesAndPerms]);

  useEffect(() => {
    if (tab === 1) {
      void loadUsers();
    }
  }, [tab, loadUsers]);

  const permissionsByModule = useMemo(() => {
    const grouped = new Map<string, PermissionItem[]>();
    for (const perm of permissions) {
      const list = grouped.get(perm.module) ?? [];
      list.push(perm);
      grouped.set(perm.module, list);
    }
    return Array.from(grouped.entries());
  }, [permissions]);

  const openCreateRole = () => {
    setEditingRole(null);
    setRoleName('');
    setRoleSlug('');
    setRoleDescription('');
    setSelectedPermIds([]);
    setSelectedMenuKeys(['dashboard']);
    setRoleFormError(null);
    setRoleDialogOpen(true);
  };

  const openEditRole = (role: RoleItem) => {
    setEditingRole(role);
    setRoleName(role.name);
    setRoleSlug(role.slug);
    setRoleDescription(role.description);
    setSelectedPermIds(role.permissions.map((p) => p._id));
    setSelectedMenuKeys(role.menuKeys);
    setRoleFormError(null);
    setRoleDialogOpen(true);
  };

  const togglePermission = (permId: string) => {
    setSelectedPermIds((prev) =>
      prev.includes(permId) ? prev.filter((id) => id !== permId) : [...prev, permId]
    );
  };

  const toggleMenuKey = (key: string) => {
    setSelectedMenuKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleSaveRole = async () => {
    if (roleName.trim().length < 2) {
      setRoleFormError('Role name must be at least 2 characters');
      return;
    }
    if (!/^[a-z0-9_]{2,60}$/.test(roleSlug.trim())) {
      setRoleFormError('Slug must be 2–60 lowercase letters, numbers, or underscores');
      return;
    }
    if (selectedPermIds.length === 0) {
      showWarning('Please select at least one permission for this role');
      setRoleFormError('Select at least one permission');
      return;
    }
    setSavingRole(true);
    setRoleFormError(null);
    try {
      if (editingRole) {
        await roleService.updateRole(editingRole._id, {
          name: roleName.trim(),
          description: roleDescription.trim(),
          permissionIds: selectedPermIds,
          menuKeys: selectedMenuKeys,
        });
        showSuccess('Role updated successfully');
      } else {
        await roleService.createRole({
          name: roleName.trim(),
          slug: roleSlug.trim(),
          description: roleDescription.trim(),
          permissionIds: selectedPermIds,
          menuKeys: selectedMenuKeys,
        });
        showSuccess('Role created successfully');
      }
      setConfirmSaveOpen(false);
      setRoleDialogOpen(false);
      await loadRolesAndPerms();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      const msg = axiosErr.response?.data?.message || 'Failed to save role';
      setRoleFormError(msg);
      showError(msg);
    } finally {
      setSavingRole(false);
    }
  };

  const openAssignUserModal = (user: UserListItem) => {
    setAssignUser(user);
    setAssignRoleIds(user.roles.map((r) => r._id));
  };

  const handleSaveUserRoles = async () => {
    if (!assignUser || assignRoleIds.length === 0) return;
    setSavingUserRoles(true);
    try {
      await roleService.assignUserRoles(assignUser._id, assignRoleIds);
      showSuccess('User roles updated successfully');
      setAssignUser(null);
      await loadUsers();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      const msg = axiosErr.response?.data?.message || 'Failed to update user roles';
      setError(msg);
      showError(msg);
    } finally {
      setSavingUserRoles(false);
    }
  };

  return (
    <Box sx={{ maxWidth: 1120 }}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Roles &amp; Permissions
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Configure role permissions, menu visibility, and user role assignments.
          </Typography>
        </Box>
        {tab === 0 && (
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openCreateRole}
          >
            Create Role
          </Button>
        )}
      </Stack>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Paper variant="outlined" sx={{ borderRadius: 2, borderColor: 'divider' }}>
        <Tabs
          value={tab}
          onChange={(_e, next) => setTab(next)}
          sx={{ px: 2, borderBottom: '1px solid', borderColor: 'divider' }}
        >
          <Tab label="Roles & Permissions" />
          <Tab label="User Role Assignments" />
        </Tabs>

        {tab === 0 && (
          <Box sx={{ p: 2 }}>
            {loadingRoles ? (
              <Stack spacing={1.5} sx={{ p: 1 }}>
                <Skeleton variant="rounded" height={42} />
                <Skeleton variant="rounded" height={42} />
                <Skeleton variant="rounded" height={42} />
              </Stack>
            ) : (
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Role</TableCell>
                      <TableCell>Slug</TableCell>
                      <TableCell>Permissions</TableCell>
                      <TableCell>Menu Keys</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {roles.map((role) => (
                      <TableRow key={role._id} hover>
                        <TableCell>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Typography variant="body2" fontWeight={600}>
                              {role.name}
                            </Typography>
                            {role.isSystem && (
                              <Chip label="System" size="small" variant="outlined" />
                            )}
                          </Stack>
                          <Typography variant="caption" color="text.secondary">
                            {role.description}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <code>{role.slug}</code>
                        </TableCell>
                        <TableCell>{role.permissions.length} assigned</TableCell>
                        <TableCell>
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                            {role.menuKeys.slice(0, 4).map((mk) => (
                              <Chip key={mk} label={mk} size="small" />
                            ))}
                            {role.menuKeys.length > 4 && (
                              <Chip
                                label={`+${role.menuKeys.length - 4}`}
                                size="small"
                                variant="outlined"
                              />
                            )}
                          </Stack>
                        </TableCell>
                        <TableCell align="right">
                          <Button
                            size="small"
                            startIcon={<EditOutlinedIcon fontSize="small" />}
                            onClick={() => openEditRole(role)}
                          >
                            Edit
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Box>
        )}

        {tab === 1 && (
          <Box sx={{ p: 2 }}>
            <DataTableToolbar
              search={usersSearch}
              onSearchChange={(val) => {
                setUsersSearch(val);
                setUsersPage(0);
              }}
              searchPlaceholder="Search users by name or email..."
              hasActiveFilters={Boolean(usersRoleFilter || usersStatusFilter)}
              activeFilterCount={[usersRoleFilter, usersStatusFilter].filter(Boolean).length}
              onClearFiltersOnly={() => {
                setUsersRoleFilter('');
                setUsersStatusFilter('');
                setUsersPage(0);
              }}
              onClearAll={() => {
                setUsersSearch('');
                setUsersRoleFilter('');
                setUsersStatusFilter('');
                setUsersPage(0);
              }}
            >
              <TextField
                select
                size="small"
                label="Role"
                value={usersRoleFilter}
                onChange={(e) => {
                  setUsersRoleFilter(e.target.value);
                  setUsersPage(0);
                }}
                sx={{ minWidth: 165 }}
              >
                <MenuItem value="">All Roles</MenuItem>
                {roles.map((r) => (
                  <MenuItem key={r._id} value={r._id}>
                    {r.name}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                select
                size="small"
                label="Status"
                value={usersStatusFilter}
                onChange={(e) => {
                  setUsersStatusFilter(e.target.value);
                  setUsersPage(0);
                }}
                sx={{ minWidth: 145 }}
              >
                <MenuItem value="">All Statuses</MenuItem>
                <MenuItem value="true">Active</MenuItem>
                <MenuItem value="false">Inactive</MenuItem>
              </TextField>
            </DataTableToolbar>

            {loadingUsers ? (
              <Stack spacing={1.5}>
                <Skeleton variant="rounded" height={42} />
                <Skeleton variant="rounded" height={42} />
              </Stack>
            ) : (
              <>
                <TableContainer>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>User</TableCell>
                        <TableCell>Email</TableCell>
                        <TableCell>Assigned Roles</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {users.map((u) => (
                        <TableRow key={u._id} hover>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>
                              {u.firstName} {u.lastName}
                            </Typography>
                          </TableCell>
                          <TableCell>{u.email}</TableCell>
                          <TableCell>
                            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                              {u.roles.map((r) => (
                                <Chip key={r._id} label={r.name} size="small" color="primary" variant="outlined" />
                              ))}
                            </Stack>
                          </TableCell>
                          <TableCell align="right">
                            <Button size="small" onClick={() => openAssignUserModal(u)}>
                              Assign Roles
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
                <TablePagination
                  component="div"
                  count={usersTotal}
                  page={usersPage}
                  onPageChange={(_e, nextPage) => setUsersPage(nextPage)}
                  rowsPerPage={usersRowsPerPage}
                  onRowsPerPageChange={(e) => {
                    setUsersRowsPerPage(parseInt(e.target.value, 10));
                    setUsersPage(0);
                  }}
                />
              </>
            )}
          </Box>
        )}
      </Paper>

      {/* Create / Edit Role Dialog */}
      <Dialog
        open={roleDialogOpen}
        onClose={() => setRoleDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>{editingRole ? `Edit Role: ${editingRole.name}` : 'Create New Role'}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2.5} sx={{ mt: 0.5 }}>
            {roleFormError && <Alert severity="error">{roleFormError}</Alert>}
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                label="Role Name"
                fullWidth
                value={roleName}
                onChange={(e) => setRoleName(e.target.value)}
              />
              <TextField
                label="Slug"
                fullWidth
                disabled={Boolean(editingRole)}
                value={roleSlug}
                onChange={(e) => setRoleSlug(e.target.value)}
                helperText="Lowercase letters, numbers, underscores (e.g. team_lead)"
              />
            </Stack>
            <TextField
              label="Description"
              fullWidth
              value={roleDescription}
              onChange={(e) => setRoleDescription(e.target.value)}
            />

            <Divider />
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Menu Visibility
              </Typography>
              <Stack direction="row" flexWrap="wrap" gap={1}>
                {AVAILABLE_MENU_KEYS.map((mk) => (
                  <FormControlLabel
                    key={mk}
                    control={
                      <Checkbox
                        size="small"
                        checked={selectedMenuKeys.includes(mk)}
                        onChange={() => toggleMenuKey(mk)}
                      />
                    }
                    label={mk}
                  />
                ))}
              </Stack>
            </Box>

            <Divider />
            <Box>
              <Typography variant="subtitle2" gutterBottom>
                Permissions ({selectedPermIds.length} selected)
              </Typography>
              <Stack spacing={2}>
                {permissionsByModule.map(([mod, perms]) => (
                  <Box key={mod}>
                    <Typography
                      variant="caption"
                      fontWeight={700}
                      color="text.secondary"
                      sx={{ textTransform: 'uppercase' }}
                    >
                      {mod}
                    </Typography>
                    <Box
                      sx={{
                        display: 'grid',
                        gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                        gap: 0.5,
                      }}
                    >
                      {perms.map((p) => (
                        <FormControlLabel
                          key={p._id}
                          control={
                            <Checkbox
                              size="small"
                              checked={selectedPermIds.includes(p._id)}
                              onChange={() => togglePermission(p._id)}
                            />
                          }
                          label={
                            <Typography variant="body2">{p.key}</Typography>
                          }
                        />
                      ))}
                    </Box>
                  </Box>
                ))}
              </Stack>
            </Box>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRoleDialogOpen(false)} disabled={savingRole}>
            Cancel
          </Button>
          <LoadingButton
            variant="contained"
            loading={savingRole}
            loadingText="Saving..."
            onClick={() => {
              if (editingRole?.isSystem) {
                setConfirmSaveOpen(true);
              } else {
                void handleSaveRole();
              }
            }}
            disabled={!roleName.trim() || !roleSlug.trim()}
          >
            Save Role
          </LoadingButton>
        </DialogActions>
      </Dialog>

      <ConfirmDialog
        open={confirmSaveOpen}
        title="Confirm System Role Update"
        message={`You are modifying permissions for the system role "${editingRole?.name}". This will immediately affect all users assigned to this role. Continue?`}
        confirmLabel="Update Role"
        confirmColor="warning"
        loading={savingRole}
        onConfirm={() => void handleSaveRole()}
        onClose={() => setConfirmSaveOpen(false)}
      />

      {/* Assign Roles to User Dialog */}
      <Dialog
        open={Boolean(assignUser)}
        onClose={() => setAssignUser(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>
          Assign Roles — {assignUser?.firstName} {assignUser?.lastName}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1}>
            {roles.map((r) => (
              <FormControlLabel
                key={r._id}
                control={
                  <Checkbox
                    checked={assignRoleIds.includes(r._id)}
                    onChange={() =>
                      setAssignRoleIds((prev) =>
                        prev.includes(r._id)
                          ? prev.filter((id) => id !== r._id)
                          : [...prev, r._id]
                      )
                    }
                  />
                }
                label={r.name}
              />
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAssignUser(null)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={savingUserRoles || assignRoleIds.length === 0}
            onClick={handleSaveUserRoles}
          >
            {savingUserRoles ? 'Saving...' : 'Save Roles'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
