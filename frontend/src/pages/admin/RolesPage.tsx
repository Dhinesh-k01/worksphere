import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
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
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import { AxiosError } from 'axios';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { LoadingButton } from '../../components/common/LoadingButton';
import { useToast } from '../../components/common/ToastProvider';
import {
  getActiveMenuItems,
  getCategorizedMenus,
  getMenuIcon,
} from '../../config/menuRegistry';
import {
  PermissionItem,
  RoleItem,
  roleService,
  UserListItem,
} from '../../services/roleService';

const CATEGORIZED_MENUS = getCategorizedMenus();
const ALL_ACTIVE_MENU_ITEMS = getActiveMenuItems();

const MODULE_LABELS: Record<string, string> = {
  users: 'Users',
  employee: 'Employees',
  department: 'Departments',
  client: 'Client Master',
  client_portal: 'Client Portal',
  project: 'Projects',
  task: 'Tasks',
  ticket: 'Ticketing System',
  time_entry: 'Time Tracking',
  timesheet: 'Timesheets',
  chat: 'Team Chat',
  meeting: 'Meetings',
  events: 'Events Recorder',
  document: 'Project Repository',
  reimbursement: 'Reimbursements',
  reminder: 'Reminders & Notifications',
  eod: 'EOD Reports',
  attendance: 'Attendance',
  hr_config: 'HR & Attendance Configuration',
  leave: 'Leave Management',
  reports: 'Reports & Analytics',
  roles: 'Roles & Permissions',
  audit: 'Audit Logs',
  settings: 'System Settings',
};

const formatModuleLabel = (mod: string) =>
  MODULE_LABELS[mod] ?? mod.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

const formatPermissionLabel = (key: string) =>
  key
    .split('.')
    .map((part) => part.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()))
    .join(' — ');

const toRoleSlug = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);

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
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [roleDescription, setRoleDescription] = useState('');
  const [selectedPermIds, setSelectedPermIds] = useState<string[]>([]);
  const [selectedMenuKeys, setSelectedMenuKeys] = useState<string[]>(['dashboard']);
  const [savingRole, setSavingRole] = useState(false);
  const [roleFormError, setRoleFormError] = useState<string | null>(null);
  const [collapsedPermModules, setCollapsedPermModules] = useState<Record<string, boolean>>({});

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
    setSlugManuallyEdited(false);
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
    setSlugManuallyEdited(true);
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
    const effectiveSlug = (roleSlug.trim() || toRoleSlug(roleName)).toLowerCase();
    if (roleName.trim().length < 2) {
      setRoleFormError('Role name must be at least 2 characters');
      return;
    }
    if (!/^[a-z0-9_]{2,60}$/.test(effectiveSlug)) {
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
          slug: effectiveSlug,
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
                          <IconButton
                            size="small"
                            title="Edit Role"
                            aria-label="Edit Role"
                            onClick={() => openEditRole(role)}
                          >
                            <EditOutlinedIcon fontSize="small" />
                          </IconButton>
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
                required
                value={roleName}
                onChange={(e) => {
                  const val = e.target.value;
                  setRoleName(val);
                  if (!editingRole && !slugManuallyEdited) {
                    setRoleSlug(toRoleSlug(val));
                  }
                }}
              />
              <TextField
                label="System Slug (Auto-generated)"
                fullWidth
                disabled={Boolean(editingRole)}
                value={roleSlug}
                onChange={(e) => {
                  const val = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
                  setRoleSlug(val);
                  setSlugManuallyEdited(val.length > 0);
                }}
                helperText={
                  editingRole
                    ? 'Internal system identifier (locked after creation)'
                    : 'Unique internal key used by permissions & APIs (e.g. digital_marketing). Auto-filled from Role Name.'
                }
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
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1}
                sx={{ mb: 1.5 }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  Side Menu Access (
                  {ALL_ACTIVE_MENU_ITEMS.filter((m) => selectedMenuKeys.includes(m.id)).length} /{' '}
                  {ALL_ACTIVE_MENU_ITEMS.length} enabled)
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() =>
                      setSelectedMenuKeys(ALL_ACTIVE_MENU_ITEMS.map((m) => m.id))
                    }
                  >
                    Allow All Menus
                  </Button>
                  <Button
                    size="small"
                    variant="text"
                    color="inherit"
                    onClick={() => setSelectedMenuKeys([])}
                  >
                    Remove All Menus
                  </Button>
                </Stack>
              </Stack>

              <Stack spacing={1.5}>
                {CATEGORIZED_MENUS.map(({ category, items }) => {
                  const catIds = items.map((m) => m.id);
                  const selectedInCat = catIds.filter((id) =>
                    selectedMenuKeys.includes(id)
                  ).length;
                  const allInCat = catIds.length > 0 && selectedInCat === catIds.length;
                  const someInCat = selectedInCat > 0 && selectedInCat < catIds.length;

                  return (
                    <Box
                      key={category.id}
                      sx={{
                        p: 1.5,
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                        bgcolor: '#F8FAFC',
                      }}
                    >
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        justifyContent="space-between"
                        alignItems={{ xs: 'flex-start', sm: 'center' }}
                        spacing={1}
                        sx={{ mb: 0.75 }}
                      >
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Checkbox
                            size="small"
                            checked={allInCat}
                            indeterminate={someInCat}
                            onChange={() => {
                              if (allInCat) {
                                setSelectedMenuKeys((prev) =>
                                  prev.filter((k) => !catIds.includes(k))
                                );
                              } else {
                                setSelectedMenuKeys((prev) =>
                                  Array.from(new Set([...prev, ...catIds]))
                                );
                              }
                            }}
                            sx={{ p: 0.25 }}
                          />
                          <Box sx={{ color: 'text.secondary', display: 'flex' }}>
                            {getMenuIcon(category.iconKey)}
                          </Box>
                          <Typography variant="subtitle2" fontWeight={700}>
                            {category.label}
                          </Typography>
                          <Chip
                            size="small"
                            label={`${selectedInCat}/${catIds.length}`}
                            color={allInCat ? 'primary' : 'default'}
                            variant={selectedInCat > 0 ? 'filled' : 'outlined'}
                            sx={{ height: 20, fontSize: 11 }}
                          />
                        </Stack>
                        <Stack direction="row" spacing={0.5}>
                          <Button
                            size="small"
                            onClick={() =>
                              setSelectedMenuKeys((prev) =>
                                Array.from(new Set([...prev, ...catIds]))
                              )
                            }
                          >
                            Allow All
                          </Button>
                          <Button
                            size="small"
                            color="inherit"
                            onClick={() =>
                              setSelectedMenuKeys((prev) =>
                                prev.filter((k) => !catIds.includes(k))
                              )
                            }
                          >
                            Remove All
                          </Button>
                        </Stack>
                      </Stack>
                      <Box
                        sx={{
                          display: 'grid',
                          gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                          gap: 0.5,
                          pl: 3.5,
                        }}
                      >
                        {items.map((item) => (
                          <FormControlLabel
                            key={item.id}
                            control={
                              <Checkbox
                                size="small"
                                checked={selectedMenuKeys.includes(item.id)}
                                onChange={() => toggleMenuKey(item.id)}
                              />
                            }
                            label={
                              <Stack direction="row" spacing={0.75} alignItems="center">
                                <Typography variant="body2" fontWeight={500}>
                                  {item.label}
                                </Typography>
                                <Typography variant="caption" color="text.secondary">
                                  ({item.route})
                                </Typography>
                              </Stack>
                            }
                          />
                        ))}
                      </Box>
                    </Box>
                  );
                })}
              </Stack>
            </Box>

            <Divider />
            <Box>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1}
                sx={{ mb: 1.5 }}
              >
                <Typography variant="subtitle2" fontWeight={700}>
                  Permissions ({selectedPermIds.length} / {permissions.length} selected)
                </Typography>
                <Stack direction="row" spacing={1}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => setSelectedPermIds(permissions.map((p) => p._id))}
                  >
                    Allow All Permissions
                  </Button>
                  <Button
                    size="small"
                    variant="text"
                    color="inherit"
                    onClick={() => setSelectedPermIds([])}
                  >
                    Remove All
                  </Button>
                </Stack>
              </Stack>
              <Stack spacing={1.5}>
                {permissionsByModule.map(([mod, perms]) => {
                  const modIds = perms.map((p) => p._id);
                  const selectedInMod = modIds.filter((id) => selectedPermIds.includes(id)).length;
                  const allInModSelected = modIds.length > 0 && selectedInMod === modIds.length;
                  const isCollapsed = Boolean(collapsedPermModules[mod]);
                  return (
                    <Box
                      key={mod}
                      sx={{
                        p: 1.5,
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                        bgcolor: '#FAFCFF',
                      }}
                    >
                      <Stack
                        direction={{ xs: 'column', sm: 'row' }}
                        justifyContent="space-between"
                        alignItems={{ xs: 'flex-start', sm: 'center' }}
                        spacing={1}
                        sx={{ mb: isCollapsed ? 0 : 1 }}
                      >
                        <Stack direction="row" spacing={0.75} alignItems="center">
                          <IconButton
                            size="small"
                            onClick={() =>
                              setCollapsedPermModules((prev) => ({ ...prev, [mod]: !prev[mod] }))
                            }
                            aria-label={`Toggle ${mod} permissions`}
                          >
                            {isCollapsed ? <ExpandMoreIcon fontSize="small" /> : <ExpandLessIcon fontSize="small" />}
                          </IconButton>
                          <Typography variant="subtitle2" fontWeight={700}>
                            {formatModuleLabel(mod)}
                          </Typography>
                          <Chip
                            size="small"
                            label={`${selectedInMod}/${modIds.length}`}
                            color={allInModSelected ? 'primary' : 'default'}
                            variant={selectedInMod > 0 ? 'filled' : 'outlined'}
                            sx={{ height: 20, fontSize: 11 }}
                          />
                        </Stack>
                        <Stack direction="row" spacing={0.5}>
                          <Button
                            size="small"
                            onClick={() =>
                              setSelectedPermIds((prev) =>
                                Array.from(new Set([...prev, ...modIds]))
                              )
                            }
                          >
                            Allow All
                          </Button>
                          <Button
                            size="small"
                            color="inherit"
                            onClick={() =>
                              setSelectedPermIds((prev) =>
                                prev.filter((id) => !modIds.includes(id))
                              )
                            }
                          >
                            Remove All
                          </Button>
                        </Stack>
                      </Stack>
                      <Collapse in={!isCollapsed} timeout="auto">
                        <Box
                          sx={{
                            display: 'grid',
                            gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)' },
                            gap: 0.75,
                          }}
                        >
                          {perms.map((p) => (
                            <FormControlLabel
                              key={p._id}
                              sx={{ alignItems: 'flex-start', m: 0 }}
                              control={
                                <Checkbox
                                  size="small"
                                  checked={selectedPermIds.includes(p._id)}
                                  onChange={() => togglePermission(p._id)}
                                  sx={{ pt: 0.25 }}
                                />
                              }
                              label={
                                <Box>
                                  <Typography variant="body2" fontWeight={500}>
                                    {formatPermissionLabel(p.key)}
                                  </Typography>
                                  <Typography variant="caption" color="text.secondary" display="block">
                                    {p.description || p.key}
                                  </Typography>
                                </Box>
                              }
                            />
                          ))}
                        </Box>
                      </Collapse>
                    </Box>
                  );
                })}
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
            disabled={!roleName.trim()}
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
