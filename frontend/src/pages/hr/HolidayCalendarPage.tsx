import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Button,
  Chip,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import CalendarMonthOutlinedIcon from '@mui/icons-material/CalendarMonthOutlined';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { useNavigate } from 'react-router-dom';
import { EmptyState } from '../../components/common/EmptyState';
import { useToast } from '../../components/common/ToastProvider';
import { usePermission } from '../../hooks/usePermission';
import { HolidayItem, hrConfigService } from '../../services/hrConfigService';

const CURRENT_YEAR = new Date().getFullYear();
const MONTHS = [
  'All Months',
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const HolidayCalendarPage = () => {
  const navigate = useNavigate();
  const { showError } = useToast();
  const { hasPermission } = usePermission();
  const canManage = hasPermission('holiday.manage');

  const [year, setYear] = useState(CURRENT_YEAR);
  const [month, setMonth] = useState(0);
  const [typeFilter, setTypeFilter] = useState('');
  const [holidays, setHolidays] = useState<HolidayItem[]>([]);
  const [loading, setLoading] = useState(true);

  const loadHolidays = useCallback(async () => {
    setLoading(true);
    try {
      const list = await hrConfigService.getHolidayCalendar({
        year,
        type: typeFilter || undefined,
      });
      setHolidays(list);
    } catch {
      showError('Failed to load holiday calendar');
    } finally {
      setLoading(false);
    }
  }, [year, typeFilter, showError]);

  useEffect(() => {
    void loadHolidays();
  }, [loadHolidays]);

  const filtered = holidays.filter((h) => {
    if (h.status !== 'active') return false;
    if (month > 0) {
      const m = Number(h.dateKey.slice(5, 7));
      if (m !== month) return false;
    }
    return true;
  });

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
            Holiday Calendar
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Official company-configured holidays integrated with attendance and leave calculations.
          </Typography>
        </Box>
        {canManage && (
          <Button
            variant="outlined"
            startIcon={<SettingsOutlinedIcon />}
            onClick={() => navigate('/hr-config')}
          >
            Manage Holidays in HR Config
          </Button>
        )}
      </Stack>

      <Paper variant="outlined" sx={{ borderRadius: 2, p: 2.5 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mb: 2.5 }}>
          <TextField
            select
            size="small"
            label="Year"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            sx={{ minWidth: 120 }}
          >
            {[CURRENT_YEAR - 1, CURRENT_YEAR, CURRENT_YEAR + 1].map((y) => (
              <MenuItem key={y} value={y}>
                {y}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Month"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            sx={{ minWidth: 160 }}
          >
            {MONTHS.map((label, idx) => (
              <MenuItem key={label} value={idx}>
                {label}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            select
            size="small"
            label="Category"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="">All Categories</MenuItem>
            <MenuItem value="public">Public</MenuItem>
            <MenuItem value="national">National</MenuItem>
            <MenuItem value="festival">Festival</MenuItem>
            <MenuItem value="company">Company</MenuItem>
            <MenuItem value="optional">Optional</MenuItem>
            <MenuItem value="regional">Regional</MenuItem>
          </TextField>
        </Stack>

        {loading ? (
          <Stack spacing={1}>
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} height={44} />
            ))}
          </Stack>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<CalendarMonthOutlinedIcon />}
            title="No holidays configured"
            description={`No active company holidays found for ${year}${month > 0 ? ` (${MONTHS[month]})` : ''}.`}
          />
        ) : (
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Date</TableCell>
                  <TableCell>Day</TableCell>
                  <TableCell>Holiday</TableCell>
                  <TableCell>Category</TableCell>
                  <TableCell>Pay / Optional</TableCell>
                  <TableCell>Description</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filtered.map((h) => {
                  const dayName = new Date(`${h.dateKey}T00:00:00Z`).toLocaleDateString('en-US', {
                    weekday: 'short',
                    timeZone: 'UTC',
                  });
                  return (
                    <TableRow key={h._id} hover>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {h.dateKey}
                        </Typography>
                      </TableCell>
                      <TableCell>{dayName}</TableCell>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>
                          {h.name}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          label={h.type}
                          variant="outlined"
                          sx={{ textTransform: 'capitalize' }}
                        />
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5}>
                          <Chip
                            size="small"
                            color={h.isPaid ? 'success' : 'default'}
                            label={h.isPaid ? 'Paid' : 'Unpaid'}
                          />
                          {h.isOptional && <Chip size="small" color="info" label="Optional" />}
                        </Stack>
                      </TableCell>
                      <TableCell>{h.description || '—'}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
      </Paper>
    </Box>
  );
};
