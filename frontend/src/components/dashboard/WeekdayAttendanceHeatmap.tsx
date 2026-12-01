import { Box, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { WeekdayHeatmapRow } from '../../services/dashboardService';

const cellColor = (value: number, maxVal: number, tone: 'green' | 'amber' | 'red') => {
  if (value <= 0 || maxVal <= 0) return 'rgba(148, 163, 184, 0.1)';
  const ratio = Math.min(1, Math.max(0.18, value / maxVal));
  if (tone === 'green') return `rgba(22, 163, 74, ${(0.18 + ratio * 0.68).toFixed(2)})`;
  if (tone === 'amber') return `rgba(217, 119, 6, ${(0.18 + ratio * 0.68).toFixed(2)})`;
  return `rgba(220, 38, 38, ${(0.18 + ratio * 0.68).toFixed(2)})`;
};

export const WeekdayAttendanceHeatmap = ({
  rows,
  onCellClick,
}: {
  rows: WeekdayHeatmapRow[];
  onCellClick?: (status: 'present' | 'half_day' | 'absent', day: string) => void;
}) => {
  const maxVal = Math.max(
    1,
    ...rows.flatMap((r) => [r.present, r.halfDay, r.absent])
  );

  const metrics: Array<{ key: 'present' | 'halfDay' | 'absent'; label: string; tone: 'green' | 'amber' | 'red' }> = [
    { key: 'present', label: 'Present / Late', tone: 'green' },
    { key: 'halfDay', label: 'Half-Day', tone: 'amber' },
    { key: 'absent', label: 'Absent', tone: 'red' },
  ];

  return (
    <Paper variant="outlined" sx={{ p: 2.5, borderRadius: 2.5, height: '100%' }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
        <Box>
          <Typography variant="h6">Weekday Attendance Pattern</Typography>
          <Typography variant="caption" color="text.secondary">
            Last 30 days attendance intensity by day of week
          </Typography>
        </Box>
        <Stack direction="row" spacing={1.25} alignItems="center">
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: 'rgba(22, 163, 74, 0.75)' }} />
            <Typography variant="caption" color="text.secondary">High Present</Typography>
          </Stack>
          <Stack direction="row" spacing={0.5} alignItems="center">
            <Box sx={{ width: 10, height: 10, borderRadius: 0.5, bgcolor: 'rgba(220, 38, 38, 0.75)' }} />
            <Typography variant="caption" color="text.secondary">Absent</Typography>
          </Stack>
        </Stack>
      </Stack>

      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: `110px repeat(${rows.length}, minmax(40px, 1fr))`,
          gap: 0.75,
          alignItems: 'center',
        }}
      >
        <Box />
        {rows.map((r) => (
          <Typography key={r.day} variant="caption" fontWeight={700} textAlign="center" color="text.secondary">
            {r.day}
          </Typography>
        ))}

        {metrics.map((metric) => (
          <Box key={metric.key} sx={{ display: 'contents' }}>
            <Typography variant="caption" fontWeight={600} color="text.primary">
              {metric.label}
            </Typography>
            {rows.map((r) => {
              const val = r[metric.key];
              const mappedStatus =
                metric.key === 'halfDay' ? 'half_day' : metric.key;
              return (
                <Tooltip
                  key={`${metric.key}-${r.day}`}
                  title={`${r.day} · ${metric.label}: ${val}${onCellClick ? ' (Click to view records)' : ''}`}
                >
                  <Box
                    onClick={() => onCellClick?.(mappedStatus, r.day)}
                    sx={{
                      height: 36,
                      borderRadius: 1.25,
                      bgcolor: cellColor(val, maxVal, metric.tone),
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 12,
                      fontWeight: 700,
                      color: val > maxVal * 0.55 ? '#fff' : 'text.primary',
                      cursor: onCellClick ? 'pointer' : 'default',
                      transition: 'transform 120ms ease',
                      '&:hover': onCellClick ? { transform: 'scale(1.04)' } : undefined,
                    }}
                  >
                    {val}
                  </Box>
                </Tooltip>
              );
            })}
          </Box>
        ))}
      </Box>
    </Paper>
  );
};
