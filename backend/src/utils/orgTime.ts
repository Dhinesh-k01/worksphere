import { env } from '../config/env.js';

/**
 * Organization-timezone helpers. All attendance, reminder and EOD logic must use
 * the configured organization timezone (ORG_TIMEZONE, default Asia/Kolkata) and
 * never the backend server's local timezone.
 */

const WEEKDAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface OrgTimeParts {
  dateKey: string; // YYYY-MM-DD in org timezone
  hour: number;
  minute: number;
  weekday: number; // 0 = Sunday
  minutesOfDay: number;
}

export const getOrgTimeParts = (date: Date, timeZone = env.orgTimezone): OrgTimeParts => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const hour = Number(get('hour')) % 24;
  const minute = Number(get('minute'));

  return {
    dateKey: `${get('year')}-${get('month')}-${get('day')}`,
    hour,
    minute,
    weekday: WEEKDAY_INDEX[get('weekday')] ?? 0,
    minutesOfDay: hour * 60 + minute,
  };
};

export const getOrgDateKey = (date: Date = new Date()): string => getOrgTimeParts(date).dateKey;

/** Offset (minutes) of the timezone relative to UTC at the given instant. */
const getTimeZoneOffsetMinutes = (instant: Date, timeZone: string): number => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(instant);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour') % 24,
    get('minute'),
    get('second')
  );
  return Math.round((asUtc - instant.getTime()) / 60000);
};

/** Converts an org-local wall-clock time on a date key into a UTC instant. */
export const orgLocalToUtc = (
  dateKey: string,
  minutesOfDay = 0,
  timeZone = env.orgTimezone
): Date => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const naive = Date.UTC(y, m - 1, d, 0, minutesOfDay);
  // Two passes keep the conversion correct across DST transitions.
  let offset = getTimeZoneOffsetMinutes(new Date(naive), timeZone);
  let result = naive - offset * 60000;
  offset = getTimeZoneOffsetMinutes(new Date(result), timeZone);
  result = naive - offset * 60000;
  return new Date(result);
};

/** UTC [start, end) range covering an org-local calendar day. */
export const getOrgDayRangeUtc = (dateKey: string): { start: Date; end: Date } => {
  const start = orgLocalToUtc(dateKey, 0);
  const next = shiftDateKey(dateKey, 1);
  return { start, end: orgLocalToUtc(next, 0) };
};

export const shiftDateKey = (dateKey: string, days: number): string => {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
};

/** Parses "HH:mm" into minutes of day; returns null when invalid. */
export const parseHHmm = (value: string): number | null => {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
};
