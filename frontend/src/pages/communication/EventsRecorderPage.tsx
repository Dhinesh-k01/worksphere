import { useCallback, useEffect, useState } from 'react';
import {
  Box,
  Chip,
  Paper,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Typography,
} from '@mui/material';
import TimelineOutlinedIcon from '@mui/icons-material/TimelineOutlined';
import { DataTableToolbar } from '../../components/common/DataTableToolbar';
import { EmptyState } from '../../components/common/EmptyState';
import { FilterSelect } from '../../components/common/FilterSelect';
import { useToast } from '../../components/common/ToastProvider';
import {
  eventsService,
  OrganizationalEventItem,
} from '../../services/meetingAndEventsService';
import { ProjectItem, projectService } from '../../services/projectService';

const EVENT_TYPE_OPTIONS = [
  { value: 'attendance_checkin', label: 'Attendance Check-In' },
  { value: 'attendance_checkout', label: 'Attendance Check-Out' },
  { value: 'project_assigned', label: 'Project Assigned' },
  { value: 'task_assigned', label: 'Task Assigned' },
  { value: 'task_status_changed', label: 'Task Status Changed' },
  { value: 'time_entry_started', label: 'Time Entry Started' },
  { value: 'time_entry_stopped', label: 'Time Entry Stopped' },
  { value: 'timesheet_submitted', label: 'Timesheet Submitted' },
  { value: 'timesheet_approved', label: 'Timesheet Approved' },
  { value: 'meeting_created', label: 'Meeting Scheduled' },
  { value: 'meeting_completed', label: 'Meeting Completed' },
  { value: 'ticket_updated', label: 'Ticket Updated' },
  { value: 'reimbursement_submitted', label: 'Reimbursement Submitted' },
  { value: 'document_uploaded', label: 'Document Uploaded' },
];

export const EventsRecorderPage = () => {
  const { showError } = useToast();
  const [events, setEvents] = useState<OrganizationalEventItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [limit, setLimit] = useState(15);
  const [search, setSearch] = useState('');
  const [eventTypeFilter, setEventTypeFilter] = useState('');
  const [projectFilter, setProjectFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<ProjectItem[]>([]);

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const res = await eventsService.list({
        page: page + 1,
        limit,
        search: search.trim() || undefined,
        eventType: eventTypeFilter || undefined,
        projectId: projectFilter || undefined,
      });
      setEvents(res.items);
      setTotal(res.meta.totalItems);
    } catch {
      showError('Failed to load operational events');
    } finally {
      setLoading(false);
    }
  }, [page, limit, search, eventTypeFilter, projectFilter, showError]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  useEffect(() => {
    projectService
      .list({ page: 1, limit: 100 })
      .then((res) => setProjects(res.items))
      .catch(() => undefined);
  }, []);

  return (
    <Box>
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" fontWeight={700} gutterBottom>
          Events Recorder
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Transparent operational activity feed across projects, tasks, meetings, time tracking, and attendance.
        </Typography>
      </Box>

      <Paper variant="outlined" sx={{ borderRadius: 2 }}>
        <DataTableToolbar
          search={search}
          onSearchChange={(val) => {
            setSearch(val);
            setPage(0);
          }}
          searchPlaceholder="Search event ID or description..."
          hasActiveFilters={Boolean(eventTypeFilter || projectFilter)}
          onClearAll={() => {
            setSearch('');
            setEventTypeFilter('');
            setProjectFilter('');
            setPage(0);
          }}
        >
          <FilterSelect
            label="Event Type"
            value={eventTypeFilter}
            onChange={(val) => {
              setEventTypeFilter(val);
              setPage(0);
            }}
            options={EVENT_TYPE_OPTIONS}
          />
          {projects.length > 0 && (
            <FilterSelect
              label="Project"
              value={projectFilter}
              onChange={(val) => {
                setProjectFilter(val);
                setPage(0);
              }}
              options={projects.map((p) => ({ value: p._id, label: `${p.name} (${p.code})` }))}
            />
          )}
        </DataTableToolbar>

        {loading ? (
          <Box sx={{ p: 2.5 }}>
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton key={idx} height={44} sx={{ mb: 1 }} />
            ))}
          </Box>
        ) : events.length === 0 ? (
          <EmptyState
            icon={<TimelineOutlinedIcon />}
            title="No operational events recorded"
            description="Organizational events will appear here as teams schedule meetings, track time, and update projects."
          />
        ) : (
          <>
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Timestamp</TableCell>
                    <TableCell>Event Type</TableCell>
                    <TableCell>Actor</TableCell>
                    <TableCell>Project</TableCell>
                    <TableCell>Description</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {events.map((ev) => (
                    <TableRow key={ev._id} hover>
                      <TableCell>
                        <Typography variant="caption" color="text.secondary">
                          {new Date(ev.occurredAt).toLocaleString()}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Chip
                          size="small"
                          variant="outlined"
                          label={ev.eventType.replace(/_/g, ' ')}
                          sx={{ textTransform: 'capitalize' }}
                        />
                      </TableCell>
                      <TableCell>
                        {ev.actorUserId
                          ? `${ev.actorUserId.firstName} ${ev.actorUserId.lastName}`
                          : 'System'}
                      </TableCell>
                      <TableCell>
                        {ev.relatedProjectId
                          ? `${ev.relatedProjectId.name} (${ev.relatedProjectId.code})`
                          : '—'}
                      </TableCell>
                      <TableCell>{ev.description}</TableCell>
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
    </Box>
  );
};
