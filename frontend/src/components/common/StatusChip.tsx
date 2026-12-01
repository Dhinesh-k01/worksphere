import { Chip } from '@mui/material';

type StatusTone = 'success' | 'warning' | 'error' | 'info' | 'default';

const STATUS_STYLE_MAP: Record<string, { label: string; tone: StatusTone }> = {
  active: { label: 'Active', tone: 'success' },
  invited: { label: 'Invited', tone: 'info' },
  expired: { label: 'Expired', tone: 'error' },
  disabled: { label: 'Disabled', tone: 'default' },
  inactive: { label: 'Inactive', tone: 'default' },
  onboarding: { label: 'Onboarding', tone: 'info' },
  archived: { label: 'Archived', tone: 'default' },
  terminated: { label: 'Terminated', tone: 'error' },
  on_leave: { label: 'On Leave', tone: 'warning' },
  pending: { label: 'Pending', tone: 'warning' },
  snoozed: { label: 'Snoozed', tone: 'info' },
  sent: { label: 'Sent', tone: 'success' },
  draft: { label: 'Draft', tone: 'default' },
  submitted: { label: 'Submitted', tone: 'info' },
  under_review: { label: 'Under Review', tone: 'warning' },
  resubmitted: { label: 'Resubmitted', tone: 'info' },
  approved: { label: 'Approved', tone: 'success' },
  rejected: { label: 'Rejected', tone: 'error' },
  paid: { label: 'Paid', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'default' },
  completed: { label: 'Completed', tone: 'success' },
  in_progress: { label: 'In Progress', tone: 'info' },
  in_review: { label: 'In Review', tone: 'warning' },
  todo: { label: 'To Do', tone: 'default' },
  planning: { label: 'Planning', tone: 'default' },
  planned: { label: 'Planned', tone: 'info' },
  paused: { label: 'Paused', tone: 'warning' },
  over_allocated: { label: 'Over-Allocated', tone: 'error' },
  optimal: { label: 'Optimal', tone: 'success' },
  under_utilized: { label: 'Under-Utilized', tone: 'warning' },
  unallocated: { label: 'Unallocated', tone: 'default' },
  open: { label: 'Open', tone: 'info' },
  assigned: { label: 'Assigned', tone: 'info' },
  waiting_for_response: { label: 'Waiting for Response', tone: 'warning' },
  resolved: { label: 'Resolved', tone: 'success' },
  closed: { label: 'Closed', tone: 'default' },
  reopened: { label: 'Reopened', tone: 'error' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  rescheduled: { label: 'Rescheduled', tone: 'warning' },
  not_started: { label: 'Not Started', tone: 'default' },
  on_hold: { label: 'On Hold', tone: 'warning' },
  delayed: { label: 'Delayed', tone: 'error' },
  overdue: { label: 'Overdue', tone: 'error' },
  present: { label: 'Present', tone: 'success' },
  late: { label: 'Late', tone: 'warning' },
  half_day: { label: 'Half Day', tone: 'warning' },
  absent: { label: 'Absent', tone: 'error' },
  low: { label: 'Low', tone: 'default' },
  medium: { label: 'Medium', tone: 'info' },
  high: { label: 'High', tone: 'warning' },
  urgent: { label: 'Urgent', tone: 'error' },
  critical: { label: 'Critical', tone: 'error' },
};

const TONE_SX: Record<StatusTone, { bg: string; color: string; border: string }> = {
  success: { bg: '#DCFCE7', color: '#166534', border: '#86EFAC' },
  warning: { bg: '#FEF3C7', color: '#92400E', border: '#FDE68A' },
  error: { bg: '#FEE2E2', color: '#991B1B', border: '#FCA5A5' },
  info: { bg: '#DBEAFE', color: '#1E40AF', border: '#93C5FD' },
  default: { bg: '#F1F5F9', color: '#334155', border: '#CBD5E1' },
};

export const StatusChip = ({
  status,
  labelOverride,
}: {
  status: string;
  labelOverride?: string;
}) => {
  const key = status.toLowerCase();
  const meta = STATUS_STYLE_MAP[key] ?? {
    label: status.replace(/_/g, ' '),
    tone: 'default' as StatusTone,
  };
  const colors = TONE_SX[meta.tone];

  return (
    <Chip
      size="small"
      label={labelOverride ?? meta.label}
      sx={{
        bgcolor: colors.bg,
        color: colors.color,
        border: '1px solid',
        borderColor: colors.border,
        fontWeight: 600,
        fontSize: '0.75rem',
        textTransform: 'capitalize',
      }}
    />
  );
};
