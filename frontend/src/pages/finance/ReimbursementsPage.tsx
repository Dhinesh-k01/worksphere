import { ChangeEvent, useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControlLabel,
  Grid,
  IconButton,
  Link,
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
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import CheckCircleOutlineIcon from '@mui/icons-material/CheckCircleOutline';
import HistoryOutlinedIcon from '@mui/icons-material/HistoryOutlined';
import OpenInNewOutlinedIcon from '@mui/icons-material/OpenInNewOutlined';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import UploadFileOutlinedIcon from '@mui/icons-material/UploadFileOutlined';
import { AxiosError } from 'axios';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { LoadingButton } from '../../components/common/LoadingButton';
import { StatusChip } from '../../components/common/StatusChip';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { ProjectItem, projectService } from '../../services/projectService';
import {
  ReimbursementCategory,
  ReimbursementItem,
  ReimbursementStatus,
  ReimbursementSummary,
  reimbursementService,
} from '../../services/reimbursementService';

const CATEGORY_OPTIONS: Array<{ value: ReimbursementCategory; label: string }> = [
  { value: 'travel', label: 'Travel' },
  { value: 'food', label: 'Food & Meals' },
  { value: 'accommodation', label: 'Accommodation' },
  { value: 'transport', label: 'Local Transport' },
  { value: 'internet', label: 'Internet & Telecom' },
  { value: 'office_supplies', label: 'Office Supplies' },
  { value: 'other', label: 'Other' },
];

const STATUS_OPTIONS: Array<{ value: ReimbursementStatus; label: string }> = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'under_review', label: 'Under Review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: 'paid', label: 'Paid' },
];

const CURRENCY_OPTIONS = ['INR', 'USD', 'EUR', 'GBP'];

const formatCategory = (cat: ReimbursementCategory): string =>
  CATEGORY_OPTIONS.find((c) => c.value === cat)?.label || cat;

const formatMoney = (amount: number, currency = 'INR'): string => {
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
};

export const ReimbursementsPage = () => {
  const { showSuccess, showError } = useToast();
  const { hasPermission } = usePermission();
  const [searchParams, setSearchParams] = useSearchParams();
  const canCreate = hasPermission('reimbursement.create');
  const canReadTeam = hasPermission('reimbursement.read_team');
  const canApprove = hasPermission('reimbursement.approve');
  const canPay = hasPermission('reimbursement.pay');
  const showTeamTab = canReadTeam || canApprove || canPay;

  const [tab, setTab] = useState<'mine' | 'team'>(() =>
    (searchParams.get('status') === 'submitted' || searchParams.get('scope') === 'team') && showTeamTab
      ? 'team'
      : 'mine'
  );
  const [items, setItems] = useState<ReimbursementItem[]>([]);
  const [summary, setSummary] = useState<ReimbursementSummary>({
    totalClaimed: 0,
    pendingAmount: 0,
    approvedUnpaidAmount: 0,
    paidAmount: 0,
  });
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState(() => searchParams.get('search') ?? '');
  const [statusFilter, setStatusFilter] = useState<ReimbursementStatus | ''>(
    () => (searchParams.get('status') as ReimbursementStatus | null) ?? ''
  );
  const [categoryFilter, setCategoryFilter] = useState<ReimbursementCategory | ''>(
    () => (searchParams.get('category') as ReimbursementCategory | null) ?? ''
  );

  useEffect(() => {
    const next = new URLSearchParams();
    if (tab === 'team' && showTeamTab) next.set('scope', 'team');
    if (search) next.set('search', search);
    if (statusFilter) next.set('status', statusFilter);
    if (categoryFilter) next.set('category', categoryFilter);
    setSearchParams(next, { replace: true });
  }, [tab, showTeamTab, search, statusFilter, categoryFilter, setSearchParams]);

  // Create expense dialog
  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [formCategory, setFormCategory] = useState<ReimbursementCategory>('travel');
  const [formProjectId, setFormProjectId] = useState('');
  const [formDate, setFormDate] = useState(new Date().toISOString().slice(0, 10));
  const [formAmount, setFormAmount] = useState('');
  const [formCurrency, setFormCurrency] = useState('INR');
  const [formDescription, setFormDescription] = useState('');
  const [formReceiptUrl, setFormReceiptUrl] = useState('');
  const [formReceiptS3Key, setFormReceiptS3Key] = useState('');
  const [formSubmitImmediately, setFormSubmitImmediately] = useState(true);

  // Review dialog
  const [reviewTarget, setReviewTarget] = useState<ReimbursementItem | null>(null);
  const [reviewStatus, setReviewStatus] = useState<'under_review' | 'approved' | 'rejected'>(
    'approved'
  );
  const [reviewComment, setReviewComment] = useState('');
  const [reviewing, setReviewing] = useState(false);

  // Pay dialog
  const [payTarget, setPayTarget] = useState<ReimbursementItem | null>(null);
  const [paymentReference, setPaymentReference] = useState('');
  const [paying, setPaying] = useState(false);

  // History dialog
  const [historyTarget, setHistoryTarget] = useState<ReimbursementItem | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [listRes, summaryRes] = await Promise.all([
        reimbursementService.list({
          page: page + 1,
          limit,
          scope: tab,
          status: statusFilter,
          category: categoryFilter,
          search: search.trim() || undefined,
        }),
        reimbursementService.summary(tab),
      ]);
      setItems(listRes.items);
      setTotal(listRes.meta.totalItems);
      setSummary(summaryRes);
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to load reimbursements'
          : 'Failed to load reimbursements';
      showError(msg);
    } finally {
      setLoading(false);
    }
  }, [page, limit, tab, statusFilter, categoryFilter, search, showError]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    projectService
      .list({ page: 1, limit: 100 })
      .then((res) => setProjects(res.items))
      .catch(() => {
        /* optional project dropdown */
      });
  }, []);

  const resetCreateForm = () => {
    setFormCategory('travel');
    setFormProjectId('');
    setFormDate(new Date().toISOString().slice(0, 10));
    setFormAmount('');
    setFormCurrency('INR');
    setFormDescription('');
    setFormReceiptUrl('');
    setFormReceiptS3Key('');
    setFormSubmitImmediately(true);
  };

  const handleReceiptFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingReceipt(true);
    try {
      const { uploadUrl, s3Key, fileUrl } = await reimbursementService.presignReceiptUpload({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        folder: 'reimbursements',
      });
      await fetch(uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
      });
      setFormReceiptUrl(fileUrl);
      setFormReceiptS3Key(s3Key);
      showSuccess('Receipt uploaded');
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Receipt upload unavailable; paste a URL instead'
          : 'Receipt upload unavailable; paste a URL instead';
      showError(msg);
    } finally {
      setUploadingReceipt(false);
      e.target.value = '';
    }
  };

  const handleCreate = async () => {
    const parsedAmount = Number(formAmount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      showError('Enter a valid amount greater than 0');
      return;
    }
    if (formDescription.trim().length < 3) {
      showError('Description must be at least 3 characters');
      return;
    }
    setSubmitting(true);
    try {
      await reimbursementService.create({
        category: formCategory,
        projectId: formProjectId || null,
        expenseDate: formDate,
        amount: parsedAmount,
        currency: formCurrency,
        description: formDescription.trim(),
        receiptUrl: formReceiptUrl.trim() || undefined,
        receiptS3Key: formReceiptS3Key || undefined,
        submitImmediately: formSubmitImmediately,
      });
      showSuccess(formSubmitImmediately ? 'Expense claim submitted' : 'Expense saved as draft');
      setCreateOpen(false);
      resetCreateForm();
      await loadData();
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to create reimbursement'
          : 'Failed to create reimbursement';
      showError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDraft = async (item: ReimbursementItem) => {
    try {
      await reimbursementService.submit(item._id);
      showSuccess(`${item.reimbursementId} submitted for approval`);
      await loadData();
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to submit claim'
          : 'Failed to submit claim';
      showError(msg);
    }
  };

  const openReviewDialog = (
    item: ReimbursementItem,
    initialStatus: 'under_review' | 'approved' | 'rejected'
  ) => {
    setReviewTarget(item);
    setReviewStatus(initialStatus);
    setReviewComment('');
  };

  const handleReviewSubmit = async () => {
    if (!reviewTarget) return;
    if (reviewStatus === 'rejected' && reviewComment.trim().length < 2) {
      showError('Please provide a rejection reason');
      return;
    }
    setReviewing(true);
    try {
      await reimbursementService.review(reviewTarget._id, {
        status: reviewStatus,
        comment: reviewComment.trim() || undefined,
      });
      showSuccess(`Claim ${reviewTarget.reimbursementId} updated to ${reviewStatus}`);
      setReviewTarget(null);
      await loadData();
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to review claim'
          : 'Failed to review claim';
      showError(msg);
    } finally {
      setReviewing(false);
    }
  };

  const handleMarkPaid = async () => {
    if (!payTarget) return;
    if (paymentReference.trim().length < 2) {
      showError('Payment reference is required');
      return;
    }
    setPaying(true);
    try {
      await reimbursementService.markPaid(payTarget._id, paymentReference.trim());
      showSuccess(`Claim ${payTarget.reimbursementId} marked as paid`);
      setPayTarget(null);
      setPaymentReference('');
      await loadData();
    } catch (err) {
      const msg =
        err instanceof AxiosError
          ? err.response?.data?.message || 'Failed to record payout'
          : 'Failed to record payout';
      showError(msg);
    } finally {
      setPaying(false);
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
            Reimbursements
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Submit expense claims, attach receipts, review approvals, and track payouts.
          </Typography>
        </Box>
        {canCreate && (
          <Button
            variant="contained"
            startIcon={<AddOutlinedIcon />}
            onClick={() => setCreateOpen(true)}
          >
            Submit Expense
          </Button>
        )}
      </Stack>

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Total Claimed
              </Typography>
              <Typography variant="h5" fontWeight={700} sx={{ mt: 0.5 }}>
                {formatMoney(summary.totalClaimed)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Pending Review
              </Typography>
              <Typography variant="h5" fontWeight={700} color="warning.main" sx={{ mt: 0.5 }}>
                {formatMoney(summary.pendingAmount)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Approved (Unpaid)
              </Typography>
              <Typography variant="h5" fontWeight={700} color="info.main" sx={{ mt: 0.5 }}>
                {formatMoney(summary.approvedUnpaidAmount)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <Card variant="outlined">
            <CardContent>
              <Typography variant="caption" color="text.secondary">
                Paid Out
              </Typography>
              <Typography variant="h5" fontWeight={700} color="success.main" sx={{ mt: 0.5 }}>
                {formatMoney(summary.paidAmount)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Paper variant="outlined" sx={{ p: 2 }}>
        {showTeamTab && (
          <Tabs
            value={tab}
            onChange={(_, v) => {
              setTab(v);
              setPage(0);
            }}
            sx={{ mb: 2, borderBottom: 1, borderColor: 'divider' }}
          >
            <Tab label="My Reimbursements" value="mine" />
            <Tab label="Approvals & Payments" value="team" />
          </Tabs>
        )}

        <DataTableToolbar
          search={search}
          onSearchChange={(v) => {
            setSearch(v);
            setPage(0);
          }}
          searchPlaceholder="Search by ID or description..."
          hasActiveFilters={Boolean(search || statusFilter || categoryFilter)}
          onClearAll={() => {
            setSearch('');
            setStatusFilter('');
            setCategoryFilter('');
            setPage(0);
          }}
        >
          <FilterSelect
            label="Status"
            value={statusFilter}
            options={STATUS_OPTIONS}
            onChange={(v) => {
              setStatusFilter(v as ReimbursementStatus | '');
              setPage(0);
            }}
          />
          <FilterSelect
            label="Category"
            value={categoryFilter}
            options={CATEGORY_OPTIONS}
            onChange={(v) => {
              setCategoryFilter(v as ReimbursementCategory | '');
              setPage(0);
            }}
          />
        </DataTableToolbar>

        {loading ? (
          <Stack spacing={1.5} sx={{ mt: 2 }}>
            {[1, 2, 3, 4].map((row) => (
              <Skeleton key={row} variant="rounded" height={48} />
            ))}
          </Stack>
        ) : items.length === 0 ? (
          <EmptyState
            icon={<ReceiptLongOutlinedIcon fontSize="large" />}
            title="No reimbursements found"
            description={
              tab === 'mine'
                ? 'Submit an expense claim to track approvals and payouts.'
                : 'No team claims match the current filters.'
            }
          />
        ) : (
          <>
            <TableContainer sx={{ mt: 2 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Claim</TableCell>
                    {tab === 'team' && <TableCell>Employee</TableCell>}
                    <TableCell>Category & Project</TableCell>
                    <TableCell>Expense Date</TableCell>
                    <TableCell align="right">Amount</TableCell>
                    <TableCell>Receipt</TableCell>
                    <TableCell>Status</TableCell>
                    <TableCell align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((item) => (
                    <TableRow key={item._id} hover>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {item.reimbursementId}
                        </Typography>
                        <Typography variant="caption" color="text.secondary" noWrap sx={{ maxWidth: 240, display: 'block' }}>
                          {item.description}
                        </Typography>
                      </TableCell>
                      {tab === 'team' && (
                        <TableCell>
                          <Typography variant="body2">
                            {item.employeeId
                              ? `${item.employeeId.firstName} ${item.employeeId.lastName}`
                              : item.userId
                                ? `${item.userId.firstName} ${item.userId.lastName}`
                                : '—'}
                          </Typography>
                          {item.employeeId?.employeeCode && (
                            <Typography variant="caption" color="text.secondary">
                              {item.employeeId.employeeCode}
                            </Typography>
                          )}
                        </TableCell>
                      )}
                      <TableCell>
                        <Typography variant="body2">{formatCategory(item.category)}</Typography>
                        {item.projectId?.name && (
                          <Typography variant="caption" color="text.secondary">
                            {item.projectId.name}
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        {new Date(item.expenseDate).toLocaleDateString()}
                      </TableCell>
                      <TableCell align="right">
                        <Typography variant="body2" fontWeight={600}>
                          {formatMoney(item.amount, item.currency)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        {item.receiptUrl ? (
                          <Link
                            href={item.receiptUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            underline="hover"
                            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}
                          >
                            View <OpenInNewOutlinedIcon sx={{ fontSize: 14 }} />
                          </Link>
                        ) : (
                          <Typography variant="caption" color="text.secondary">
                            None
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell>
                        <Stack spacing={0.5} alignItems="flex-start">
                          <StatusChip status={item.status} />
                          {item.paymentReference && (
                            <Typography variant="caption" color="text.secondary">
                              Ref: {item.paymentReference}
                            </Typography>
                          )}
                        </Stack>
                      </TableCell>
                      <TableCell align="right">
                        <Stack direction="row" spacing={0.5} justifyContent="flex-end">
                          {tab === 'mine' &&
                            canCreate &&
                            (item.status === 'draft' || item.status === 'rejected') && (
                              <Tooltip title="Submit for Approval">
                                <IconButton
                                  size="small"
                                  color="primary"
                                  onClick={() => void handleSubmitDraft(item)}
                                >
                                  <SendOutlinedIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          {tab === 'team' &&
                            canApprove &&
                            (item.status === 'submitted' || item.status === 'under_review') && (
                              <Tooltip title="Review / Approve / Reject">
                                <IconButton
                                  size="small"
                                  color="primary"
                                  onClick={() => openReviewDialog(item, 'approved')}
                                >
                                  <CheckCircleOutlineIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          {tab === 'team' && canPay && item.status === 'approved' && (
                            <Tooltip title="Record Payment">
                              <IconButton
                                size="small"
                                color="success"
                                onClick={() => {
                                  setPayTarget(item);
                                  setPaymentReference('');
                                }}
                              >
                                <PaidOutlinedIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          <Tooltip title="View History">
                            <IconButton
                              size="small"
                              onClick={() => setHistoryTarget(item)}
                            >
                              <HistoryOutlinedIcon fontSize="small" />
                            </IconButton>
                          </Tooltip>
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
              onPageChange={(_, p) => setPage(p)}
              rowsPerPage={limit}
              onRowsPerPageChange={(e) => {
                setLimit(parseInt(e.target.value, 10));
                setPage(0);
              }}
            />
          </>
        )}
      </Paper>

      {/* Create Expense Dialog */}
      <Dialog open={createOpen} onClose={() => setCreateOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Submit Expense Claim</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                select
                label="Category"
                value={formCategory}
                onChange={(e) => setFormCategory(e.target.value as ReimbursementCategory)}
                fullWidth
              >
                {CATEGORY_OPTIONS.map((opt) => (
                  <MenuItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </MenuItem>
                ))}
              </TextField>
              <TextField
                type="date"
                label="Expense Date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                fullWidth
              />
            </Stack>

            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
              <TextField
                type="number"
                label="Amount"
                value={formAmount}
                onChange={(e) => setFormAmount(e.target.value)}
                inputProps={{ min: 0.01, step: '0.01' }}
                fullWidth
              />
              <TextField
                select
                label="Currency"
                value={formCurrency}
                onChange={(e) => setFormCurrency(e.target.value)}
                sx={{ minWidth: 120 }}
              >
                {CURRENCY_OPTIONS.map((cur) => (
                  <MenuItem key={cur} value={cur}>
                    {cur}
                  </MenuItem>
                ))}
              </TextField>
            </Stack>

            <TextField
              select
              label="Project (Optional)"
              value={formProjectId}
              onChange={(e) => setFormProjectId(e.target.value)}
              fullWidth
            >
              <MenuItem value="">None (General Expense)</MenuItem>
              {projects.map((p) => (
                <MenuItem key={p._id} value={p._id}>
                  {p.code} - {p.name}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Description"
              value={formDescription}
              onChange={(e) => setFormDescription(e.target.value)}
              multiline
              rows={3}
              fullWidth
            />

            <Stack direction="row" spacing={1.5} alignItems="center">
              <TextField
                label="Receipt URL (Optional)"
                value={formReceiptUrl}
                onChange={(e) => setFormReceiptUrl(e.target.value)}
                placeholder="https://..."
                fullWidth
              />
              <Button
                component="label"
                variant="outlined"
                startIcon={<UploadFileOutlinedIcon />}
                disabled={uploadingReceipt}
                sx={{ whiteSpace: 'nowrap', height: 56 }}
              >
                {uploadingReceipt ? 'Uploading...' : 'Upload'}
                <input type="file" hidden onChange={handleReceiptFileUpload} />
              </Button>
            </Stack>

            <FormControlLabel
              control={
                <Checkbox
                  checked={formSubmitImmediately}
                  onChange={(e) => setFormSubmitImmediately(e.target.checked)}
                />
              }
              label="Submit immediately for approval (uncheck to save as Draft)"
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCreateOpen(false)}>Cancel</Button>
          <LoadingButton variant="contained" loading={submitting} onClick={handleCreate}>
            {formSubmitImmediately ? 'Submit Claim' : 'Save Draft'}
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Review Dialog */}
      <Dialog
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        maxWidth="xs"
        fullWidth
      >
        <DialogTitle>Review Claim {reviewTarget?.reimbursementId}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {reviewTarget && (
              <Typography variant="body2" color="text.secondary">
                {formatMoney(reviewTarget.amount, reviewTarget.currency)} —{' '}
                {reviewTarget.description}
              </Typography>
            )}
            <TextField
              select
              label="Decision"
              value={reviewStatus}
              onChange={(e) =>
                setReviewStatus(e.target.value as 'under_review' | 'approved' | 'rejected')
              }
              fullWidth
            >
              <MenuItem value="under_review">Mark Under Review</MenuItem>
              <MenuItem value="approved">Approve</MenuItem>
              <MenuItem value="rejected">Reject</MenuItem>
            </TextField>
            <TextField
              label={reviewStatus === 'rejected' ? 'Rejection Reason (Required)' : 'Comment (Optional)'}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              multiline
              rows={2}
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReviewTarget(null)}>Cancel</Button>
          <LoadingButton
            variant="contained"
            color={reviewStatus === 'rejected' ? 'error' : 'primary'}
            loading={reviewing}
            onClick={handleReviewSubmit}
          >
            Confirm
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* Mark Paid Dialog */}
      <Dialog open={Boolean(payTarget)} onClose={() => setPayTarget(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Record Payment — {payTarget?.reimbursementId}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {payTarget && (
              <Alert severity="info">
                Amount to disburse: <strong>{formatMoney(payTarget.amount, payTarget.currency)}</strong>
              </Alert>
            )}
            <TextField
              label="Payment Reference / Transaction ID"
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              placeholder="e.g. NEFT-987654321"
              fullWidth
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPayTarget(null)}>Cancel</Button>
          <LoadingButton variant="contained" color="success" loading={paying} onClick={handleMarkPaid}>
            Mark as Paid
          </LoadingButton>
        </DialogActions>
      </Dialog>

      {/* History Dialog */}
      <Dialog
        open={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        maxWidth="sm"
        fullWidth
      >
        <DialogTitle>Claim History — {historyTarget?.reimbursementId}</DialogTitle>
        <DialogContent dividers>
          {historyTarget && (
            <Stack spacing={2}>
              {historyTarget.rejectionReason && (
                <Alert severity="error">
                  <strong>Rejection Reason:</strong> {historyTarget.rejectionReason}
                </Alert>
              )}
              {historyTarget.paymentReference && (
                <Alert severity="success">
                  <strong>Payment Reference:</strong> {historyTarget.paymentReference}
                </Alert>
              )}
              <Divider />
              <Stack spacing={1.5}>
                {historyTarget.approvalHistory.map((entry, idx) => (
                  <Box key={entry._id || idx}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2" fontWeight={600} sx={{ textTransform: 'capitalize' }}>
                        {entry.action.replace(/_/g, ' ')}
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {new Date(entry.actorAt).toLocaleString()}
                      </Typography>
                    </Stack>
                    {entry.actorUserId && (
                      <Typography variant="caption" color="text.secondary">
                        By {entry.actorUserId.firstName} {entry.actorUserId.lastName}
                      </Typography>
                    )}
                    {entry.comment && (
                      <Typography variant="body2" sx={{ mt: 0.25 }}>
                        {entry.comment}
                      </Typography>
                    )}
                  </Box>
                ))}
              </Stack>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHistoryTarget(null)}>Close</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
