import { useState } from 'react';
import {
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import { AxiosError } from 'axios';
import { LoadingButton } from '../common/LoadingButton';
import { useToast } from '../common/ToastProvider';
import { attendanceLeaveService, LeaveBalanceItem } from '../../services/attendanceLeaveService';

const ACCENTS: Record<string, string> = {
  ANNUAL: '#1E40AF',
  CASUAL: '#0F766E',
  SICK: '#B45309',
  PERMISSION: '#7C3AED',
};

const unitLabel = (n: number, unit: 'days' | 'hours') =>
  `${n} ${unit === 'hours' ? (n === 1 ? 'hour' : 'hours') : n === 1 ? 'day' : 'days'}`;

interface LeaveBalanceCardsProps {
  balances: LeaveBalanceItem[];
  loading?: boolean;
  canAdjust?: boolean;
  onAdjusted?: () => void;
}

/**
 * Compact summary cards: Available = Allocated + Carry Forward − Used.
 * Pending requests are shown separately and never reduce "Available".
 */
export const LeaveBalanceCards = ({
  balances,
  loading,
  canAdjust,
  onAdjusted,
}: LeaveBalanceCardsProps) => {
  const { showSuccess, showError } = useToast();
  const [adjusting, setAdjusting] = useState<LeaveBalanceItem | null>(null);
  const [allocated, setAllocated] = useState('');
  const [carryForward, setCarryForward] = useState('');
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  if (loading) {
    return (
      <Box sx={gridSx}>
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} variant="rounded" height={132} />
        ))}
      </Box>
    );
  }

  if (balances.length === 0) {
    return (
      <Typography variant="body2" color="text.secondary">
        No leave balances are configured for this year.
      </Typography>
    );
  }

  const openAdjust = (b: LeaveBalanceItem) => {
    setAdjusting(b);
    setAllocated(String(b.allocated));
    setCarryForward(String(b.carryForward));
    setReason('');
  };

  const saveAdjust = async () => {
    if (!adjusting) return;
    setSaving(true);
    try {
      await attendanceLeaveService.adjustBalance(adjusting._id, {
        allocated: Number(allocated),
        carryForward: Number(carryForward),
        reason: reason.trim(),
      });
      showSuccess('Leave balance adjusted');
      setAdjusting(null);
      onAdjusted?.();
    } catch (err) {
      const axiosErr = err as AxiosError<{ message?: string }>;
      showError(axiosErr.response?.data?.message || 'Failed to adjust balance');
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Box sx={gridSx}>
        {balances.map((b) => {
          const total = b.allocated + b.carryForward;
          const usedPct = total > 0 ? Math.min(100, (b.used / total) * 100) : 0;
          const pendingPct = total > 0 ? Math.min(100 - usedPct, (b.pending / total) * 100) : 0;
          const accent = ACCENTS[b.leaveTypeId.code] ?? '#334155';
          return (
            <Paper
              key={b._id}
              variant="outlined"
              sx={{ p: 2, borderRadius: 2, borderTop: `3px solid ${accent}`, position: 'relative' }}
            >
              <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
                <Typography variant="subtitle2" fontWeight={700}>
                  {b.leaveTypeId.name}
                </Typography>
                {canAdjust && (
                  <Tooltip title="Adjust allocation">
                    <IconButton size="small" onClick={() => openAdjust(b)} aria-label={`Adjust ${b.leaveTypeId.name}`}>
                      <TuneOutlinedIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                )}
              </Stack>
              <Stack direction="row" alignItems="baseline" spacing={0.75} sx={{ mt: 0.5 }}>
                <Typography variant="h5" fontWeight={700} sx={{ color: b.available < 0 ? 'error.main' : accent }}>
                  {b.available}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  of {unitLabel(total, b.unit)} available
                </Typography>
              </Stack>
              <Box sx={{ position: 'relative', mt: 1.25, mb: 1 }}>
                <LinearProgress
                  variant="buffer"
                  value={usedPct}
                  valueBuffer={usedPct + pendingPct}
                  aria-label={`${b.leaveTypeId.name} usage`}
                  sx={{
                    height: 8,
                    borderRadius: 4,
                    bgcolor: '#EEF2F7',
                    '& .MuiLinearProgress-bar1Buffer': { bgcolor: accent },
                    '& .MuiLinearProgress-bar2Buffer': { bgcolor: `${accent}55` },
                    '& .MuiLinearProgress-dashed': { display: 'none' },
                  }}
                />
              </Box>
              <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
                <Metric label="Allocated" value={b.allocated} />
                {b.carryForward > 0 && <Metric label="Carry fwd" value={b.carryForward} />}
                <Metric label="Used" value={b.used} />
                <Metric label="Pending" value={b.pending} highlight={b.pending > 0} />
              </Stack>
              {b.unit === 'hours' && (
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>
                  Tracked in hours
                </Typography>
              )}
            </Paper>
          );
        })}
      </Box>

      <Dialog open={Boolean(adjusting)} onClose={() => setAdjusting(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Adjust {adjusting?.leaveTypeId.name}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2" color="text.secondary">
              Used: {adjusting?.used} · Pending: {adjusting?.pending}. The new total cannot be lower than used +
              pending.
            </Typography>
            <TextField
              label={`Allocated (${adjusting?.unit ?? 'days'})`}
              type="number"
              value={allocated}
              onChange={(e) => setAllocated(e.target.value)}
              inputProps={{ min: 0, step: adjusting?.unit === 'hours' ? 0.25 : 0.5 }}
            />
            <TextField
              label={`Carry forward (${adjusting?.unit ?? 'days'})`}
              type="number"
              value={carryForward}
              onChange={(e) => setCarryForward(e.target.value)}
              inputProps={{ min: 0, step: 0.5 }}
            />
            <TextField
              label="Reason (recorded in audit log)"
              required
              multiline
              minRows={2}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              helperText={reason.trim().length < 5 ? 'At least 5 characters' : ' '}
            />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAdjusting(null)} disabled={saving}>
            Cancel
          </Button>
          <LoadingButton
            variant="contained"
            loading={saving}
            disabled={reason.trim().length < 5 || allocated === ''}
            onClick={saveAdjust}
          >
            Save
          </LoadingButton>
        </DialogActions>
      </Dialog>
    </>
  );
};

const gridSx = {
  display: 'grid',
  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: 'repeat(4, 1fr)' },
  gap: 1.5,
} as const;

const Metric = ({ label, value, highlight }: { label: string; value: number; highlight?: boolean }) => (
  <Box>
    <Typography variant="caption" color="text.secondary" display="block" lineHeight={1.2}>
      {label}
    </Typography>
    <Typography variant="body2" fontWeight={600} color={highlight ? 'warning.dark' : 'text.primary'}>
      {value}
    </Typography>
  </Box>
);
