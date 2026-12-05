// Launch time and the T-minus countdown. Date-only launches count to 00:00 UTC that day.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * @param {unknown} v
 * @returns {Date | null}
 */
export function parseWhen(v) {
  if (v == null || v === '') return null;
  const s = String(v).trim();
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:?\d{2})?)?$/.exec(s);
  if (!m) return null;
  const iso = m[4]
    ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}${m[7] ? (m[7] === 'Z' ? 'Z' : m[7].replace(/^([+-]\d{2})(\d{2})$/, '$1:$2')) : 'Z'}`
    : `${m[1]}-${m[2]}-${m[3]}T00:00:00Z`;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * @typedef {{ sign: '-' | '+', days: number, hours: number, minutes: number, ms: number, clock: string, short: string }} Countdown
 */

/**
 * @param {Date} at
 * @param {Date} now
 * @returns {Countdown}
 */
export function countdown(at, now) {
  const ms = at.getTime() - now.getTime();
  const sign = ms >= 0 ? '-' : '+';
  const total = Math.floor(Math.abs(ms) / 60000);
  const days = Math.floor(total / 1440);
  const hours = Math.floor((total % 1440) / 60);
  const minutes = total % 60;
  const p2 = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return {
    sign,
    days,
    hours,
    minutes,
    ms,
    clock: `T${sign}${p2(Math.min(days, 99))}:${p2(hours)}:${p2(minutes)}`,
    short: `T${sign}${days ? `${days}d ` : ''}${hours}h ${p2(minutes)}m`,
  };
}

/** "Thu 10 Dec 2026, 17:00 UTC" @param {Date} d @param {boolean} [withTime] */
export function formatDate(d, withTime = true) {
  const base = `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
  if (!withTime || (d.getUTCHours() === 0 && d.getUTCMinutes() === 0)) return base;
  return `${base}, ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')} UTC`;
}
