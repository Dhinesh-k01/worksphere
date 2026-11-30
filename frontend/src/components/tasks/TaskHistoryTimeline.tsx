import { Avatar, Box, Chip, Paper, Stack, Typography } from '@mui/material';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import HistoryIcon from '@mui/icons-material/History';
import { EmptyState } from '../common/EmptyState';
import { StatusChip } from '../common/StatusChip';
import { TaskHistoryEntry } from '../../services/taskService';

const STATUS_DOT: Record<string, string> = {
  todo: '#64748B',
  in_progress: '#2563EB',
  in_review: '#D97706',
  completed: '#16A34A',
};

const actorName = (h: TaskHistoryEntry) => {
  const p = h.changedByEmployeeId ?? h.changedByUserId;
  return p ? `${p.firstName} ${p.lastName}` : 'Unknown user';
};

/** Vertical timeline of every status transition, newest first. */
export const TaskHistoryTimeline = ({ entries }: { entries: TaskHistoryEntry[] }) => {
  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<HistoryIcon fontSize="inherit" />}
        title="No status changes yet"
        description="Every status change and its reason will appear here."
      />
    );
  }

  return (
    <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0, position: 'relative' }}>
      {entries.map((h, idx) => {
        const name = actorName(h);
        const initials = name
          .split(' ')
          .map((n) => n[0])
          .join('')
          .slice(0, 2)
          .toUpperCase();
        const isLast = idx === entries.length - 1;
        const isCreation = h.previousStatus === null;
        return (
          <Box component="li" key={h._id} sx={{ display: 'flex', gap: 2, position: 'relative', pb: isLast ? 0 : 2.5 }}>
            <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexShrink: 0 }}>
              <Box
                sx={{
                  width: 12,
                  height: 12,
                  borderRadius: '50%',
                  mt: 0.75,
                  bgcolor: STATUS_DOT[h.newStatus] ?? '#64748B',
                  boxShadow: '0 0 0 4px #fff, 0 0 0 5px #E2E8F0',
                }}
              />
              {!isLast && <Box sx={{ width: 2, flex: 1, bgcolor: '#E2E8F0', mt: 0.75 }} />}
            </Box>
            <Paper variant="outlined" sx={{ flex: 1, p: 1.75, borderRadius: 2, minWidth: 0 }}>
              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                justifyContent="space-between"
                alignItems={{ xs: 'flex-start', sm: 'center' }}
                spacing={1}
              >
                <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                  {isCreation ? (
                    <Typography variant="body2" fontWeight={600}>
                      Created as
                    </Typography>
                  ) : (
                    <>
                      <StatusChip status={h.previousStatus!} />
                      <ArrowForwardIcon sx={{ fontSize: 16 }} color="action" />
                    </>
                  )}
                  <StatusChip status={h.newStatus} />
                  {h.additionalMetadata?.isReopen && (
                    <Chip label="Reopened" size="small" color="warning" variant="outlined" />
                  )}
                </Stack>
                <Typography variant="caption" color="text.secondary" sx={{ whiteSpace: 'nowrap' }}>
                  {new Date(h.changedAt).toLocaleString(undefined, {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </Typography>
              </Stack>
              <Typography
                variant="body2"
                sx={{ mt: 1.25, pl: 1.5, borderLeft: '3px solid #E2E8F0', color: 'text.primary', wordBreak: 'break-word' }}
              >
                {h.reason}
              </Typography>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 1.25 }}>
                <Avatar
                  src={h.changedByEmployeeId?.profilePhotoUrl}
                  sx={{ width: 22, height: 22, fontSize: 10, bgcolor: 'primary.main' }}
                >
                  {initials}
                </Avatar>
                <Typography variant="caption" color="text.secondary">
                  {name}
                </Typography>
              </Stack>
            </Paper>
          </Box>
        );
      })}
    </Box>
  );
};
