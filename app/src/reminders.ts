import { Linking, Platform } from 'react-native';

/**
 * Daily streak reminders as real calendar events (a repeating event with an alert), so they work
 * without push notifications or a server: download an .ics file (Apple Calendar, Outlook) or open
 * a pre-filled Google Calendar event.
 */

const TITLE = 'Zumi: keep your streak going';
const DETAILS = 'A five-minute lesson keeps your streak alive.';

function appUrl(): string {
  if (Platform.OS === 'web' && typeof location !== 'undefined') return location.origin;
  return 'https://zumi-fawn.vercel.app';
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** The next time the clock shows hour:00 (today if it is still ahead, otherwise tomorrow). */
export function nextOccurrence(hour: number, now = new Date()): Date {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hour, 0, 0);
  if (start.getTime() <= now.getTime()) start.setDate(start.getDate() + 1);
  return start;
}

/** Local "floating" date-time, e.g. 20261201T190000. */
function floating(date: Date): string {
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}T${pad(date.getHours())}${pad(date.getMinutes())}00`;
}

function utcStamp(date: Date): string {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
}

export function reminderIcs(hour: number, now = new Date()): string {
  const start = nextOccurrence(hour, now);
  const end = new Date(start.getTime() + 10 * 60_000);
  const url = appUrl();
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Zumi//Daily reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:zumi-daily-${hour}-${start.getTime()}@zumi`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${floating(start)}`,
    `DTEND:${floating(end)}`,
    'RRULE:FREQ=DAILY',
    `SUMMARY:${escapeText(TITLE)}`,
    `DESCRIPTION:${escapeText(`${DETAILS} ${url}`)}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(TITLE)}`,
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}

export function googleCalendarUrl(hour: number, now = new Date()): string {
  const start = nextOccurrence(hour, now);
  const end = new Date(start.getTime() + 10 * 60_000);
  const zone = (() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return '';
    }
  })();
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: TITLE,
    details: `${DETAILS} ${appUrl()}`,
    dates: `${floating(start)}/${floating(end)}`,
    recur: 'RRULE:FREQ=DAILY',
  });
  if (zone) params.set('ctz', zone);
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** Start the .ics download (web). Returns false where downloads are not possible. */
export function downloadReminder(hour: number): boolean {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return false;
  const blob = new Blob([reminderIcs(hour)], { type: 'text/calendar;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = href;
  link.download = 'zumi-daily-reminder.ics';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 5000);
  return true;
}

export async function openGoogleCalendar(hour: number): Promise<void> {
  const url = googleCalendarUrl(hour);
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  await Linking.openURL(url);
}

export function formatHour(hour: number): string {
  const suffix = hour < 12 ? 'AM' : 'PM';
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display}:00 ${suffix}`;
}
