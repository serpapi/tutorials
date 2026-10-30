import { DEFAULT_DAYS_UNTIL_CHECK_IN } from './constants.js';

// Loopback and private-network addresses (e.g. during local development) can't be
// geolocated, so for those we let the lookup service use our own public IP instead
export function isPrivateIp(ip) {
  return (
    !ip ||
    ip === '::1' ||
    ip.startsWith('127.') ||
    ip.startsWith('10.') ||
    ip.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ||
    /^f[cd]/i.test(ip)
  );
}

// Dates as YYYY-MM-DD in UTC, which is the format the Airbnb engine expects
export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

export function addDays(date, days) {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

// The optional checkIn query parameter as a Date, or null if it isn't a valid YYYY-MM-DD date
export function parseCheckIn(checkIn) {
  // Default to a stay a month out, since Airbnb has few listings left for the coming days
  if (checkIn === undefined) {
    return addDays(new Date(), DEFAULT_DAYS_UNTIL_CHECK_IN);
  }
  if (typeof checkIn !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(checkIn)) {
    return null;
  }
  const date = new Date(`${checkIn}T00:00:00Z`);
  return isNaN(date) ? null : date;
}
