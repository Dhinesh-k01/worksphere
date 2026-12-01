import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Chip,
  MenuItem,
  Paper,
  Skeleton,
  Stack,
  Tab,
  Tabs,
  TextField,
  Typography,
} from '@mui/material';
import CakeOutlinedIcon from '@mui/icons-material/CakeOutlined';
import EmojiEventsOutlinedIcon from '@mui/icons-material/EmojiEventsOutlined';
import { EmptyState } from '../../components/common/EmptyState';
import { useToast } from '../../components/common/ToastProvider';
import { hrConfigService } from '../../services/hrConfigService';

const MONTHS = [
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

export const CelebrationsPage = () => {
  const { showError } = useToast();
  const [tab, setTab] = useState(0);
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<Awaited<ReturnType<typeof hrConfigService.getCelebrations>> | null>(
    null
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await hrConfigService.getCelebrations({ month, upcomingDays: 30 });
      setData(res);
    } catch {
      showError('Failed to load birthdays & work anniversaries');
    } finally {
      setLoading(false);
    }
  }, [month, showError]);

  useEffect(() => {
    void load();
  }, [load]);

  const formatMonthDay = (m: number, d: number) => `${MONTHS[m - 1]?.slice(0, 3) ?? ''} ${d}`;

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
            Work Anniversaries & Birthdays
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Celebrate employee milestones, years of service, and upcoming team birthdays.
          </Typography>
        </Box>
        <TextField
          select
          size="small"
          label="Calendar Month"
          value={month}
          onChange={(e) => setMonth(Number(e.target.value))}
          sx={{ minWidth: 160 }}
        >
          {MONTHS.map((label, idx) => (
            <MenuItem key={label} value={idx + 1}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      </Stack>

      {loading ? (
        <Stack spacing={2}>
          <Skeleton height={100} />
          <Skeleton height={220} />
        </Stack>
      ) : !data ? null : (
        <Stack spacing={3}>
          {/* Today's Celebrations */}
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2}>
            <Paper variant="outlined" sx={{ p: 2.5, flex: 1, borderRadius: 2 }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                <CakeOutlinedIcon color="primary" />
                <Typography variant="h6" fontWeight={700}>
                  Today&apos;s Birthdays ({data.todaysBirthdays.length})
                </Typography>
              </Stack>
              {data.todaysBirthdays.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No birthdays today.
                </Typography>
              ) : (
                <Stack spacing={1}>
                  {data.todaysBirthdays.map((p) => (
                    <Paper key={p.employeeId} variant="outlined" sx={{ p: 1.25 }}>
                      <Typography variant="body2" fontWeight={600}>
                        {p.firstName} {p.lastName} ({p.employeeCode})
                      </Typography>
                      <Typography variant="caption" color="text.secondary">
                        {p.designation} {p.departmentName ? `· ${p.departmentName}` : ''}
                      </Typography>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Paper>

            <Paper variant="outlined" sx={{ p: 2.5, flex: 1, borderRadius: 2 }}>
              <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1.5 }}>
                <EmojiEventsOutlinedIcon color="warning" />
                <Typography variant="h6" fontWeight={700}>
                  Today&apos;s Work Anniversaries ({data.todaysAnniversaries.length})
                </Typography>
              </Stack>
              {data.todaysAnniversaries.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No work anniversaries today.
                </Typography>
              ) : (
                <Stack spacing={1}>
                  {data.todaysAnniversaries.map((p) => (
                    <Paper key={p.employeeId} variant="outlined" sx={{ p: 1.25 }}>
                      <Stack direction="row" justifyContent="space-between" alignItems="center">
                        <Box>
                          <Typography variant="body2" fontWeight={600}>
                            {p.firstName} {p.lastName} ({p.employeeCode})
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {p.designation} {p.departmentName ? `· ${p.departmentName}` : ''}
                          </Typography>
                        </Box>
                        <Chip
                          size="small"
                          color={p.isMilestone ? 'warning' : 'primary'}
                          label={`${p.yearsOfService} ${p.yearsOfService === 1 ? 'Year' : 'Years'}`}
                        />
                      </Stack>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Paper>
          </Stack>

          <Paper variant="outlined" sx={{ borderRadius: 2 }}>
            <Tabs value={tab} onChange={(_e, v) => setTab(v)} sx={{ px: 2, borderBottom: 1, borderColor: 'divider' }}>
              <Tab label={`Upcoming Birthdays (${data.upcomingBirthdays.length})`} />
              <Tab label={`Upcoming Anniversaries (${data.upcomingAnniversaries.length})`} />
              <Tab label={`${MONTHS[month - 1]} Calendar`} />
            </Tabs>

            <Box sx={{ p: 2.5 }}>
              {tab === 0 && (
                data.upcomingBirthdays.length === 0 ? (
                  <EmptyState
                    icon={<CakeOutlinedIcon />}
                    title="No upcoming birthdays"
                    description="No employee birthdays in the next 30 days (or hidden by privacy settings)."
                  />
                ) : (
                  <Stack spacing={1}>
                    {data.upcomingBirthdays.map((p) => (
                      <Paper key={p.employeeId} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Box>
                            <Typography variant="body2" fontWeight={600}>
                              {p.firstName} {p.lastName} ({p.employeeCode})
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {p.designation} {p.departmentName ? `· ${p.departmentName}` : ''}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Chip size="small" label={formatMonthDay(p.month, p.day)} variant="outlined" />
                            <Chip size="small" color="info" label={`In ${p.daysUntil}d`} />
                          </Stack>
                        </Stack>
                      </Paper>
                    ))}
                  </Stack>
                )
              )}

              {tab === 1 && (
                data.upcomingAnniversaries.length === 0 ? (
                  <EmptyState
                    icon={<EmojiEventsOutlinedIcon />}
                    title="No upcoming work anniversaries"
                    description="No employee work anniversaries in the next 30 days."
                  />
                ) : (
                  <Stack spacing={1}>
                    {data.upcomingAnniversaries.map((p) => (
                      <Paper key={p.employeeId} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between" alignItems="center">
                          <Box>
                            <Typography variant="body2" fontWeight={600}>
                              {p.firstName} {p.lastName} ({p.employeeCode})
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              {p.designation} {p.departmentName ? `· ${p.departmentName}` : ''}
                            </Typography>
                          </Box>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <Chip size="small" label={formatMonthDay(p.month, p.day)} variant="outlined" />
                            <Chip
                              size="small"
                              color={p.isMilestone ? 'warning' : 'primary'}
                              label={`${p.yearsOfService} yrs${p.isMilestone ? ' ★ Milestone' : ''}`}
                            />
                            <Chip size="small" color="info" label={`In ${p.daysUntil}d`} />
                          </Stack>
                        </Stack>
                      </Paper>
                    ))}
                  </Stack>
                )
              )}

              {tab === 2 && (
                <Stack direction={{ xs: 'column', md: 'row' }} spacing={3}>
                  <Box flex={1}>
                    <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                      Birthdays in {MONTHS[month - 1]} ({data.monthlyBirthdays.length})
                    </Typography>
                    {data.monthlyBirthdays.length === 0 ? (
                      <Typography variant="body2" color="text.secondary">
                        None this month.
                      </Typography>
                    ) : (
                      <Stack spacing={1}>
                        {data.monthlyBirthdays.map((p) => (
                          <Paper key={p.employeeId} variant="outlined" sx={{ p: 1.25 }}>
                            <Stack direction="row" justifyContent="space-between">
                              <Typography variant="body2" fontWeight={600}>
                                {p.firstName} {p.lastName}
                              </Typography>
                              <Chip size="small" label={formatMonthDay(p.month, p.day)} />
                            </Stack>
                          </Paper>
                        ))}
                      </Stack>
                    )}
                  </Box>
                  <Box flex={1}>
                    <Typography variant="subtitle2" fontWeight={700} gutterBottom>
                      Work Anniversaries in {MONTHS[month - 1]} ({data.monthlyAnniversaries.length})
                    </Typography>
                    {data.monthlyAnniversaries.length === 0 ? (
                      <Typography variant="body2" color="text.secondary">
                        None this month.
                      </Typography>
                    ) : (
                      <Stack spacing={1}>
                        {data.monthlyAnniversaries.map((p) => (
                          <Paper key={p.employeeId} variant="outlined" sx={{ p: 1.25 }}>
                            <Stack direction="row" justifyContent="space-between">
                              <Typography variant="body2" fontWeight={600}>
                                {p.firstName} {p.lastName}
                              </Typography>
                              <Stack direction="row" spacing={0.5}>
                                <Chip size="small" label={formatMonthDay(p.month, p.day)} />
                                <Chip
                                  size="small"
                                  color={p.isMilestone ? 'warning' : 'default'}
                                  label={`${p.yearsOfService}y`}
                                />
                              </Stack>
                            </Stack>
                          </Paper>
                        ))}
                      </Stack>
                    )}
                  </Box>
                </Stack>
              )}
            </Box>
          </Paper>
        </Stack>
      )}
    </Box>
  );
};
