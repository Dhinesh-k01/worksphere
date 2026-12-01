import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import {
  createHoliday,
  createLeavePolicy,
  deleteHoliday,
  exportAttendanceMasterCsv,
  getAttendanceMaster,
  getAttendanceMasterEmployeeDaily,
  getAttendancePolicy,
  getCelebrations,
  getEmployeeProfileHrSummary,
  getHrOverview,
  getLeaveYearSettings,
  getWorkingDaysSchedule,
  importHolidays,
  listBalanceTransactions,
  listConfigHistory,
  listHolidays,
  listLeavePolicies,
  previewLeaveAllocation,
  runMonthlyAccrual,
  updateAttendancePolicy,
  updateHoliday,
  updateLeavePolicy,
  updateLeaveYearSettings,
  updateWorkingDaysSchedule,
} from '../controllers/hrConfig.controller.js';
import { authenticate } from '../middlewares/auth.middleware.js';
import { requireAnyPermission, requirePermissions } from '../middlewares/rbac.middleware.js';
import { validateRequest } from '../middlewares/validate.middleware.js';
import { objectIdParamSchema } from '../validators/common.validator.js';
import {
  attendanceMasterQuerySchema,
  createHolidaySchema,
  createLeavePolicySchema,
  importHolidaysSchema,
  previewLeaveAllocationSchema,
  runAccrualSchema,
  updateAttendancePolicySchema,
  updateHolidaySchema,
  updateLeavePolicySchema,
  updateLeaveYearSchema,
  updateWorkingDaysSchema,
} from '../validators/hrConfig.validator.js';
import { z } from 'zod';
import { objectIdSchema } from '../validators/common.validator.js';

const router = Router();
router.use(authenticate);

const employeeIdParamSchema = z.object({ employeeId: objectIdSchema });

router.get(
  '/overview',
  requireAnyPermission(PERMISSIONS.HR_CONFIG_READ, PERMISSIONS.HR_CONFIG_MANAGE),
  getHrOverview
);

// Leave Policies
router.get(
  '/leave-policies',
  requireAnyPermission(PERMISSIONS.HR_CONFIG_READ, PERMISSIONS.LEAVE_POLICY_MANAGE),
  listLeavePolicies
);
router.post(
  '/leave-policies',
  requirePermissions(PERMISSIONS.LEAVE_POLICY_MANAGE),
  validateRequest({ body: createLeavePolicySchema }),
  createLeavePolicy
);
router.patch(
  '/leave-policies/:id',
  requirePermissions(PERMISSIONS.LEAVE_POLICY_MANAGE),
  validateRequest({ params: objectIdParamSchema, body: updateLeavePolicySchema }),
  updateLeavePolicy
);
router.post(
  '/leave-policies/preview',
  requireAnyPermission(PERMISSIONS.HR_CONFIG_READ, PERMISSIONS.LEAVE_POLICY_MANAGE),
  validateRequest({ body: previewLeaveAllocationSchema }),
  previewLeaveAllocation
);

// Monthly Accrual & Balance History
router.post(
  '/accrual/run',
  requirePermissions(PERMISSIONS.LEAVE_ACCRUAL_MANAGE),
  validateRequest({ body: runAccrualSchema }),
  runMonthlyAccrual
);
router.get(
  '/accrual/transactions',
  requireAnyPermission(
    PERMISSIONS.HR_CONFIG_READ,
    PERMISSIONS.LEAVE_ACCRUAL_MANAGE,
    PERMISSIONS.LEAVE_BALANCE_READ
  ),
  listBalanceTransactions
);

// Holiday Calendar
router.get('/holidays', listHolidays);
router.post(
  '/holidays',
  requirePermissions(PERMISSIONS.HOLIDAY_MANAGE),
  validateRequest({ body: createHolidaySchema }),
  createHoliday
);
router.patch(
  '/holidays/:id',
  requirePermissions(PERMISSIONS.HOLIDAY_MANAGE),
  validateRequest({ params: objectIdParamSchema, body: updateHolidaySchema }),
  updateHoliday
);
router.delete(
  '/holidays/:id',
  requirePermissions(PERMISSIONS.HOLIDAY_MANAGE),
  validateRequest({ params: objectIdParamSchema }),
  deleteHoliday
);
router.post(
  '/holidays/import',
  requirePermissions(PERMISSIONS.HOLIDAY_MANAGE),
  validateRequest({ body: importHolidaysSchema }),
  importHolidays
);

// Working Days & Weekly Off
router.get(
  '/working-days',
  requireAnyPermission(PERMISSIONS.HR_CONFIG_READ, PERMISSIONS.ATTENDANCE_POLICY_MANAGE),
  getWorkingDaysSchedule
);
router.put(
  '/working-days',
  requirePermissions(PERMISSIONS.ATTENDANCE_POLICY_MANAGE),
  validateRequest({ body: updateWorkingDaysSchema }),
  updateWorkingDaysSchedule
);

// Leave Year Settings
router.get(
  '/leave-year',
  requireAnyPermission(PERMISSIONS.HR_CONFIG_READ, PERMISSIONS.HR_CONFIG_MANAGE),
  getLeaveYearSettings
);
router.put(
  '/leave-year',
  requirePermissions(PERMISSIONS.HR_CONFIG_MANAGE),
  validateRequest({ body: updateLeaveYearSchema }),
  updateLeaveYearSettings
);

// Attendance Policy
router.get(
  '/attendance-policy',
  requireAnyPermission(
    PERMISSIONS.HR_CONFIG_READ,
    PERMISSIONS.ATTENDANCE_POLICY_MANAGE,
    PERMISSIONS.ATTENDANCE_REMINDER_CONFIGURE
  ),
  getAttendancePolicy
);
router.put(
  '/attendance-policy',
  requireAnyPermission(
    PERMISSIONS.ATTENDANCE_POLICY_MANAGE,
    PERMISSIONS.ATTENDANCE_REMINDER_CONFIGURE
  ),
  validateRequest({ body: updateAttendancePolicySchema }),
  updateAttendancePolicy
);

// Configuration Audit History
router.get(
  '/history',
  requireAnyPermission(PERMISSIONS.HR_CONFIG_READ, PERMISSIONS.HR_CONFIG_MANAGE),
  listConfigHistory
);

// Monthly Attendance Master
router.get(
  '/attendance-master',
  requirePermissions(PERMISSIONS.ATTENDANCE_MASTER_READ),
  validateRequest({ query: attendanceMasterQuerySchema }),
  getAttendanceMaster
);
router.get(
  '/attendance-master/export',
  requirePermissions(PERMISSIONS.ATTENDANCE_MASTER_EXPORT),
  validateRequest({ query: attendanceMasterQuerySchema }),
  exportAttendanceMasterCsv
);
router.get(
  '/attendance-master/:employeeId/daily',
  requirePermissions(PERMISSIONS.ATTENDANCE_MASTER_READ),
  validateRequest({ params: employeeIdParamSchema }),
  getAttendanceMasterEmployeeDaily
);

// Employee Profile HR Summary (Leave Balances + Monthly Attendance)
router.get(
  '/employees/:employeeId/profile-summary',
  requirePermissions('employee.read'),
  validateRequest({ params: employeeIdParamSchema }),
  getEmployeeProfileHrSummary
);

// Holiday Calendar (readable by employees with attendance.read or holiday/hr_config permissions)
router.get(
  '/holidays/calendar',
  requireAnyPermission('attendance.read', PERMISSIONS.HOLIDAY_MANAGE, PERMISSIONS.HR_CONFIG_READ),
  listHolidays
);

// Work Anniversaries & Birthdays
router.get(
  '/celebrations',
  requirePermissions(PERMISSIONS.HR_CELEBRATIONS_READ),
  getCelebrations
);

export default router;
