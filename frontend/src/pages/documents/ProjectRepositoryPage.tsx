import { useCallback, useEffect, useState } from 'react';
import {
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
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import ArchiveOutlinedIcon from '@mui/icons-material/ArchiveOutlined';
import CreateNewFolderOutlinedIcon from '@mui/icons-material/CreateNewFolderOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import FolderOutlinedIcon from '@mui/icons-material/FolderOutlined';
import FolderSpecialOutlinedIcon from '@mui/icons-material/FolderSpecialOutlined';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import { AxiosError } from 'axios';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import {
  ProjectDocumentItem,
  ProjectFolderItem,
  projectRepositoryService,
} from '../../services/projectRepositoryService';
import { ProjectItem, projectService } from '../../services/projectService';

export const ProjectRepositoryPage = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = usePermission();
  const canUpload = hasPermission('document.upload');
  const canManage = hasPermission('document.manage');

  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [folders, setFolders] = useState<ProjectFolderItem[]>([]);
  const [selectedFolderId, setSelectedFolderId] = useState('');
  const [documents, setDocuments] = useState<ProjectDocumentItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [search, setSearch] = useState('');
  const [mimeFilter, setMimeFilter] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loading, setLoading] = useState(false);

  // Create Folder dialog
  const [folderOpen, setFolderOpen] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);

  // Upload Document / Version dialog
  const [uploadOpen, setUploadOpen] = useState(false);
  const [versionTarget, setVersionTarget] = useState<ProjectDocumentItem | null>(null);
  const [docName, setDocName] = useState('');
  const [docDescription, setDocDescription] = useState('');
  const [docFileUrl, setDocFileUrl] = useState('');
  const [docMimeType, setDocMimeType] = useState('application/pdf');
  const [docClientVisible, setDocClientVisible] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  // Version History dialog
  const [historyDoc, setHistoryDoc] = useState<ProjectDocumentItem | null>(null);

  useEffect(() => {
    projectService
      .list({ page: 1, limit: 100 })
      .then((res) => {
        setProjects(res.items);
        if (res.items.length > 0) setSelectedProjectId(res.items[0]._id);
      })
      .catch(() => showError('Failed to load projects'));
  }, [showError]);

  const loadRepo = useCallback(async () => {
    if (!selectedProjectId) return;
    setLoading(true);
    try {
      const [folderList, docRes] = await Promise.all([
        projectRepositoryService.listFolders(selectedProjectId),
        projectRepositoryService.listDocuments({
          projectId: selectedProjectId,
          folderId: selectedFolderId || undefined,
          mimeType: mimeFilter || undefined,
          includeArchived: includeArchived ? 'true' : 'false',
          search: search.trim() || undefined,
          page: page + 1,
          limit,
        }),
      ]);
      setFolders(folderList);
      setDocuments(docRes.items);
      setTotal(docRes.meta.totalItems);
    } catch {
      showError('Failed to load project repository');
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId, selectedFolderId, mimeFilter, includeArchived, search, page, limit, showError]);

  useEffect(() => {
    void loadRepo();
  }, [loadRepo]);

  const handleCreateFolder = async () => {
    if (!selectedProjectId || !folderName.trim()) return;
    setSavingFolder(true);
    try {
      await projectRepositoryService.createFolder({
        projectId: selectedProjectId,
        name: folderName.trim(),
      });
      setFolderName('');
      setFolderOpen(false);
      showSuccess('Folder created');
      await loadRepo();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to create folder');
    } finally {
      setSavingFolder(false);
    }
  };

  const openNewUpload = () => {
    setVersionTarget(null);
    setDocName('');
    setDocDescription('');
    setDocFileUrl('');
    setDocMimeType('application/pdf');
    setDocClientVisible(false);
    setSelectedFile(null);
    setUploadOpen(true);
  };

  const openVersionUpload = (doc: ProjectDocumentItem) => {
    setVersionTarget(doc);
    setDocName(doc.name);
    setDocDescription('');
    setDocFileUrl('');
    setDocMimeType(doc.mimeType);
    setSelectedFile(null);
    setUploadOpen(true);
  };

  const handleUploadSubmit = async () => {
    if (!selectedProjectId) return;
    setUploading(true);
    try {
      let finalUrl = docFileUrl.trim();
      let s3Key: string | undefined;
      let mimeType = docMimeType;
      let sizeBytes: number | undefined;

      if (selectedFile) {
        mimeType = selectedFile.type || docMimeType;
        sizeBytes = selectedFile.size;
        const presign = await projectRepositoryService.presignS3Upload({
          fileName: selectedFile.name,
          mimeType,
          sizeBytes,
        });
        await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': mimeType },
          body: selectedFile,
        });
        finalUrl = presign.fileUrl;
        s3Key = presign.key;
      }

      if (!finalUrl) {
        showError('Please choose a file or provide a valid document URL');
        setUploading(false);
        return;
      }

      if (versionTarget) {
        await projectRepositoryService.addVersion(versionTarget._id, {
          fileUrl: finalUrl,
          s3Key,
          mimeType,
          sizeBytes,
          note: docDescription.trim() || undefined,
        });
        showSuccess('New document version uploaded');
      } else {
        await projectRepositoryService.createDocument({
          projectId: selectedProjectId,
          folderId: selectedFolderId || null,
          name: docName.trim() || selectedFile?.name || 'Untitled Document',
          description: docDescription.trim() || undefined,
          fileUrl: finalUrl,
          s3Key,
          mimeType,
          sizeBytes,
          clientVisible: docClientVisible,
        });
        showSuccess('Document uploaded');
      }
      setUploadOpen(false);
      await loadRepo();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Upload failed');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: ProjectDocumentItem) => {
    try {
      const res = await projectRepositoryService.getDownloadUrl(doc._id);
      window.open(res.url, '_blank', 'noopener,noreferrer');
    } catch {
      showError('Failed to open document');
    }
  };

  const handleToggleClientShare = async (doc: ProjectDocumentItem) => {
    try {
      await projectRepositoryService.updateDocument(doc._id, {
        clientVisible: !doc.clientVisible,
      });
      showSuccess(doc.clientVisible ? 'Removed client access' : 'Shared with client');
      await loadRepo();
    } catch {
      showError('Failed to update sharing permissions');
    }
  };

  const handleToggleArchive = async (doc: ProjectDocumentItem) => {
    try {
      await projectRepositoryService.updateDocument(doc._id, {
        isArchived: !doc.isArchived,
      });
      showSuccess(doc.isArchived ? 'Document restored' : 'Document archived');
      await loadRepo();
    } catch {
      showError('Failed to update archive state');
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
            Project Repository
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Organize project documents in folders, track version history, and control client sharing.
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.25}>
          {canUpload && selectedProjectId && (
            <>
              <Button
                variant="outlined"
                startIcon={<CreateNewFolderOutlinedIcon />}
                onClick={() => setFolderOpen(true)}
              >
                New Folder
              </Button>
              <Button
                variant="contained"
                startIcon={<UploadFileOutlinedIcon />}
                onClick={openNewUpload}
              >
                Upload Document
              </Button>
            </>
          )}
        </Stack>
      </Stack>

      <Paper variant="outlined" sx={{ p: 2, mb: 2.5, borderRadius: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
          <TextField
            select
            size="small"
            label="Select Project"
            value={selectedProjectId}
            onChange={(e) => {
              setSelectedProjectId(e.target.value);
              setSelectedFolderId('');
              setPage(0);
            }}
            sx={{ minWidth: 260 }}
          >
            {projects.map((p) => (
              <MenuItem key={p._id} value={p._id}>
                {p.name} ({p.code})
              </MenuItem>
            ))}
          </TextField>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Chip
              icon={<FolderOutlinedIcon />}
              label="All Files"
              color={selectedFolderId === '' ? 'primary' : 'default'}
              variant={selectedFolderId === '' ? 'filled' : 'outlined'}
              onClick={() => {
                setSelectedFolderId('');
                setPage(0);
              }}
            />
            {folders.map((f) => (
              <Chip
                key={f._id}
                icon={<FolderOutlinedIcon />}
                label={f.name}
                color={selectedFolderId === f._id ? 'primary' : 'default'}
                variant={selectedFolderId === f._id ? 'filled' : 'outlined'}
                onClick={() => {
                  setSelectedFolderId(f._id);
                  setPage(0);
                }}
              />
            ))}
          </Stack>
        </Stack>
      </Paper>

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <DataTableToolbar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(0);
          }}
          searchPlaceholder="Search documents..."
          hasActiveFilters={Boolean(mimeFilter || includeArchived)}
          onClearAll={() => {
            setSearch('');
            setMimeFilter('');
            setIncludeArchived(false);
            setPage(0);
          }}
        >
          <FilterSelect
            label="File Type"
            value={mimeFilter}
            onChange={(val) => {
              setMimeFilter(val);
              setPage(0);
            }}
            options={[
              { value: 'pdf', label: 'PDF' },
              { value: 'word', label: 'Word (DOC/DOCX)' },
              { value: 'excel', label: 'Excel (XLS/XLSX)' },
              { value: 'image', label: 'Images' },
              { value: 'zip', label: 'ZIP Archives' },
            ]}
          />
          <FormControlLabel
            control={
              <Checkbox
                size="small"
                checked={includeArchived}
                onChange={(e) => {
                  setIncludeArchived(e.target.checked);
                  setPage(0);
                }}
              />
            }
            label="Show Archived"
          />
        </DataTableToolbar>

        {loading ? (
          <Box sx={{ p: 2.5 }}>
            {Array.from({ length: 4 }).map((_, idx) => (
              <Skeleton key={idx} height={48} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : documents.length === 0 ? (
          <EmptyState
            icon={<FolderSpecialOutlinedIcon />}
            title="No documents in this folder"
            description="Upload a document or create a folder to organize project deliverables."
          />
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Document</TableCell>
                    <TableCell>Folder</TableCell>
                    <TableCell>Version</TableCell>
                    <TableCell>Client Visibility</TableCell>
                    <TableCell>Owner</TableCell>
                    <TableCell>Updated</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {documents.map((d) => (
                    <TableRow key={d._id} hover>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {d.name} {d.isArchived && <Chip size="small" label="Archived" />}
                        </Typography>
                        {d.description && (
                          <Typography variant="caption" color="text.secondary">
                            {d.description}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>{d.folderId?.name || 'Root'}</TableCell>
                      <TableCell>
                        <Chip size="small" label={`v${d.currentVersion}`} variant="outlined" />
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          color={d.clientVisible ? 'success' : 'default'}
                          label={d.clientVisible ? 'Client Shared' : 'Internal Only'}
                        />
                      </TableCell>
                      <TableCell>
                        {d.ownerUserId
                          ? `${d.ownerUserId.firstName} ${d.ownerUserId.lastName}`
                          : '—'}
                      </TableCell>
                      <TableCell>{new Date(d.updatedAt).toLocaleDateString()}</TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          <Tooltip title="Download / Open">
                            <IconButton size="small" onClick={() => void handleDownload(d)}>
                              <DownloadOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          <Tooltip title="Version History">
                            <IconButton size="small" onClick={() => setHistoryDoc(d)}>
                              <HistoryOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
                          {canUpload && (
                            <Tooltip title="Upload New Version">
                              <IconButton size="small" onClick={() => openVersionUpload(d)}>
                                <UploadFileOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canManage && (
                            <>
                              <Tooltip
                                title={d.clientVisible ? 'Revoke Client Access' : 'Share with Client'}
                              >
                                <IconButton
                                  size="small"
                                  color={d.clientVisible ? 'success' : 'default'}
                                  onClick={() => void handleToggleClientShare(d)}
                                >
                                  <ShareOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                              <Tooltip title={d.isArchived ? 'Restore' : 'Archive'}>
                                <IconButton
                                  size="small"
                                  onClick={() => void handleToggleArchive(d)}
                                >
                                  <ArchiveOutlinedIcon fontSize="small" />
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
      </Paper>

      {/* New Folder Dialog */}
      <Dialog open={folderOpen} onClose={() => setFolderOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Create Folder</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            size="small"
            label="Folder Name"
            fullWidth
            sx={{ mt: 1 }}
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFolderOpen(false)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            loading={savingFolder}
            disabled={!folderName.trim()}
            onClick={() => void handleCreateFolder()}
          >
            Create
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Upload Document / New Version Dialog */}
      <Dialog open={uploadOpen} onClose={() => setUploadOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>
          {versionTarget ? `Upload New Version: ${versionTarget.name}` : 'Upload Document'}
        </DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {!versionTarget && (
              <TextField
                size="small"
                label="Document Name"
                required
                fullWidth
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
              />
            )}
            <TextField
              size="small"
              label={versionTarget ? 'Version Note (Optional)' : 'Description (Optional)'}
              fullWidth
              value={docDescription}
              onChange={(e) => setDocDescription(e.target.value)}
            />
            <Button variant="outlined" component="label">
              {selectedFile ? `Selected: ${selectedFile.name}` : 'Select File (S3 Upload)'}
              <input
                type="file"
                hidden
                onChange={(e) => setSelectedFile(e.target.files?.[0] ?? null)}
              />
            </Button>
            <TextField
              size="small"
              label="Or Document URL"
              placeholder="https://..."
              fullWidth
              value={docFileUrl}
              onChange={(e) => setDocFileUrl(e.target.value)}
            />
            {!versionTarget && (
              <FormControlLabel
                control={
                  <Checkbox
                    checked={docClientVisible}
                    onChange={(e) => setDocClientVisible(e.target.checked)}
                  />
                }
                label="Share with authorized Client Portal users"
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUploadOpen(false)} disabled={uploading}>
            Cancel
          </Button>
          <LoadingButton
            variant="contained"
            loading={uploading}
            onClick={() => void handleUploadSubmit()}
          >
            Upload
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Version History Dialog */}
      <Dialog open={Boolean(historyDoc)} onClose={() => setHistoryDoc(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Version History — {historyDoc?.name}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={1.25}>
            {historyDoc?.versions.map((v) => (
              <Paper key={v.version} variant="outlined" sx={{ p: 1.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center">
                  <Chip size="small" label={`v${v.version}`} color="primary" />
                  <Typography variant="caption" color="text.secondary">
                    {new Date(v.uploadedAt).toLocaleString()}
                  </Typography>
                </Stack>
                {v.note && (
                  <Typography variant="body2" sx={{ mt: 0.75 }}>
                    {v.note}
                  </Typography>
                )}
              </Paper>
            ))}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryDoc(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
