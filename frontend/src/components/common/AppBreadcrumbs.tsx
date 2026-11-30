import { Breadcrumbs, Link as MuiLink, Typography } from '@mui/material';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import { Link, useLocation } from 'react-router-dom';

const LABEL_MAP: Record<string, string> = {
  roles: 'Roles & Permissions',
  employees: 'Employees',
  departments: 'Departments',
  projects: 'Projects',
  tasks: 'Tasks',
  attendance: 'Attendance & Leave',
  'attendance-master': 'Attendance Master',
  'hr-config': 'HR & Attendance Configuration',
  analytics: 'Analytics',
  'audit-logs': 'Audit Logs',
  profile: 'Profile & Settings',
  chat: 'Team Chat',
  'eod-reports': 'EOD Reports',
  notifications: 'Notifications',
};

export const AppBreadcrumbs = () => {
  const location = useLocation();
  const segments = location.pathname.split('/').filter(Boolean);

  if (segments.length === 0) {
    return (
      <Breadcrumbs separator={<NavigateNextIcon fontSize="small" />} sx={{ mb: 2 }}>
        <Typography variant="body2" color="text.primary" fontWeight={500}>
          Dashboard
        </Typography>
      </Breadcrumbs>
    );
  }

  return (
    <Breadcrumbs separator={<NavigateNextIcon fontSize="small" />} sx={{ mb: 2 }}>
      <MuiLink component={Link} to="/" underline="hover" color="text.secondary" variant="body2">
        Dashboard
      </MuiLink>
      {segments.map((seg, index) => {
        const path = `/${segments.slice(0, index + 1).join('/')}`;
        const isLast = index === segments.length - 1;
        const label = LABEL_MAP[seg] ?? (/^[a-f0-9]{24}$/i.test(seg) ? 'Details' : seg);

        return isLast ? (
          <Typography key={path} variant="body2" color="text.primary" fontWeight={500}>
            {label}
          </Typography>
        ) : (
          <MuiLink
            key={path}
            component={Link}
            to={path}
            underline="hover"
            color="text.secondary"
            variant="body2"
          >
            {label}
          </MuiLink>
        );
      })}
    </Breadcrumbs>
  );
};
