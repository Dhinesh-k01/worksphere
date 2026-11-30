import { useEffect, useState } from 'react';
import { Box, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { attendanceLeaveService, AttendanceRecord } from '../../services/attendanceLeaveService';

const monthKey = () => new Date().toISOString().slice(0, 7);

/** Current-month attendance summary for one employee (server-filtered). */
export const AttendanceSummary = ({ employeeId }: { employeeId: string }) => {
  const [records, setRecords] = useState<AttendanceRecord[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    attendanceLeaveService
      .listAttendance({ employeeId, month: monthKey(), page: 1, limit: 100 })
      .then((res) => !cancelled && setRecords(res.items))
      .catch(() => !cancelled && setRecords([]));
    return () => {
      cancelled = true;
    };
  }, [employeeId]);

  if (!records) return <Skeleton variant="rounded" height={84} />;

  const minutes = records.reduce((sum, r) => sum + (r.workingMinutes ?? 0), 0);
  const completed = records.filter((r) => r.checkOutAt);
  const avg = completed.length ? Math.round(minutes / completed.length) : 0;
  const stats = [
    { label: 'Days present', value: records.length },
    { label: 'Late arrivals', value: records.filter((r) => r.isLate).length },
    { label: 'Half days', value: records.filter((r) => r.status === 'half_day').length },
    { label: 'Hours worked', value: `${Math.floor(minutes / 60)}h ${minutes % 60}m` },
    { label: 'Avg per day', value: `${Math.floor(avg / 60)}h ${avg % 60}m` },
  ];

  return (
    <Box>
      <Typography variant="subtitle1" fontWeight={600} sx={{ mb: 1.5 }}>
        Attendance Summary ·{' '}
        {new Date().toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
      </Typography>
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(5, 1fr)' }, gap: 1.5 }}>
        {stats.map((s) => (
          <Paper key={s.label} variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
            <Stack spacing={0.25}>
              <Typography variant="caption" color="text.secondary">
                {s.label}
              </Typography>
              <Typography variant="h6" fontWeight={700}>
                {s.value}
              </Typography>
            </Stack>
          </Paper>
        ))}
      </Box>
    </Box>
  );
};
