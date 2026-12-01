import { Employee } from '../models/index.js';
import { getOrgDateKey } from '../utils/orgTime.js';

export const MILESTONE_YEARS = new Set([1, 3, 5, 10, 15, 20, 25, 30]);

export const computeYearsOfService = (joiningDate: Date, referenceDate: Date): number => {
  const jY = joiningDate.getUTCFullYear();
  const jM = joiningDate.getUTCMonth();
  const jD = joiningDate.getUTCDate();
  const rY = referenceDate.getUTCFullYear();
  const rM = referenceDate.getUTCMonth();
  const rD = referenceDate.getUTCDate();
  let years = rY - jY;
  if (rM < jM || (rM === jM && rD < jD)) {
    years -= 1;
  }
  return Math.max(0, years);
};

export const isMilestoneAnniversary = (years: number): boolean =>
  years >= 1 && (MILESTONE_YEARS.has(years) || years % 5 === 0);

const toMonthDay = (d: Date): { month: number; day: number } => ({
  month: d.getUTCMonth() + 1,
  day: d.getUTCDate(),
});

const daysUntilNextOccurrence = (month: number, day: number, todayKey: string): number => {
  const [yStr, mStr, dStr] = todayKey.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const todayUtc = Date.UTC(y, m - 1, d);
  let targetUtc = Date.UTC(y, month - 1, day);
  if (targetUtc < todayUtc) {
    targetUtc = Date.UTC(y + 1, month - 1, day);
  }
  return Math.round((targetUtc - todayUtc) / (24 * 60 * 60 * 1000));
};

export interface CelebrationPersonItem {
  employeeId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  designation: string;
  departmentName?: string;
  profilePhotoUrl?: string;
  month: number;
  day: number;
  daysUntil: number;
  yearsOfService?: number;
  isMilestone?: boolean;
}

export class CelebrationsService {
  async getCelebrations(options: { month?: number; upcomingDays?: number } = {}) {
    const upcomingDays = options.upcomingDays ?? 30;
    const todayKey = getOrgDateKey(new Date());
    const [todayYear, todayMonth, todayDay] = todayKey.split('-').map(Number);
    const targetMonth = options.month ?? todayMonth;
    const referenceDate = new Date(Date.UTC(todayYear, todayMonth - 1, todayDay));

    const employees = await Employee.find({ employmentStatus: 'active' })
      .select('employeeCode firstName lastName designation departmentId profilePhotoUrl joiningDate dateOfBirth hideBirthday')
      .populate('departmentId', 'name')
      .lean();

    const todaysBirthdays: CelebrationPersonItem[] = [];
    const upcomingBirthdays: CelebrationPersonItem[] = [];
    const monthlyBirthdays: CelebrationPersonItem[] = [];

    const todaysAnniversaries: CelebrationPersonItem[] = [];
    const upcomingAnniversaries: CelebrationPersonItem[] = [];
    const monthlyAnniversaries: CelebrationPersonItem[] = [];

    for (const emp of employees) {
      const dept = emp.departmentId as unknown as { name?: string } | null;
      const base = {
        employeeId: String(emp._id),
        employeeCode: emp.employeeCode,
        firstName: emp.firstName,
        lastName: emp.lastName,
        designation: emp.designation,
        departmentName: dept?.name,
        profilePhotoUrl: emp.profilePhotoUrl,
      };

      // Birthdays (respecting employee privacy setting hideBirthday)
      if (emp.dateOfBirth && !emp.hideBirthday) {
        const dob = new Date(emp.dateOfBirth);
        const { month, day } = toMonthDay(dob);
        const daysUntil = daysUntilNextOccurrence(month, day, todayKey);
        const item: CelebrationPersonItem = { ...base, month, day, daysUntil };

        if (daysUntil === 0) todaysBirthdays.push(item);
        else if (daysUntil > 0 && daysUntil <= upcomingDays) upcomingBirthdays.push(item);
        if (month === targetMonth) monthlyBirthdays.push(item);
      }

      // Work Anniversaries
      if (emp.joiningDate) {
        const jDate = new Date(emp.joiningDate);
        const { month, day } = toMonthDay(jDate);
        const daysUntil = daysUntilNextOccurrence(month, day, todayKey);
        const yearsOnNext =
          computeYearsOfService(jDate, referenceDate) + (daysUntil === 0 ? 0 : 1);

        if (yearsOnNext >= 1) {
          const item: CelebrationPersonItem = {
            ...base,
            month,
            day,
            daysUntil,
            yearsOfService: yearsOnNext,
            isMilestone: isMilestoneAnniversary(yearsOnNext),
          };
          if (daysUntil === 0) todaysAnniversaries.push(item);
          else if (daysUntil > 0 && daysUntil <= upcomingDays) upcomingAnniversaries.push(item);
          if (month === targetMonth) monthlyAnniversaries.push(item);
        }
      }
    }

    upcomingBirthdays.sort((a, b) => a.daysUntil - b.daysUntil);
    upcomingAnniversaries.sort((a, b) => a.daysUntil - b.daysUntil);
    monthlyBirthdays.sort((a, b) => a.day - b.day);
    monthlyAnniversaries.sort((a, b) => a.day - b.day);

    return {
      todayKey,
      targetMonth,
      todaysBirthdays,
      upcomingBirthdays,
      monthlyBirthdays,
      todaysAnniversaries,
      upcomingAnniversaries,
      monthlyAnniversaries,
    };
  }
}

export const celebrationsService = new CelebrationsService();
