// Date, Bangla digits, Bangladesh Bangla calendar, Hijri calendar, and Saturday-start week utilities

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
const EN_TO_BN = Object.fromEntries(BN_DIGITS.map((d, i) => [String(i), d]));
const BN_TO_EN = Object.fromEntries(BN_DIGITS.map((d, i) => [d, String(i)]));

export const WEEKDAYS_BN = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

export const WEEKDAYS_SHORT_BN = [
  'রবি',
  'সোম',
  'মঙ্গল',
  'বুধ',
  'বৃহঃ',
  'শুক্র',
  'শনি',
];

// Saturday-first order for UI pickers & calendar headers
export const WEEKDAYS_SAT_FIRST = [
  { day: 6, short: 'শনি', full: 'শনিবার' },
  { day: 0, short: 'রবি', full: 'রবিবার' },
  { day: 1, short: 'সোম', full: 'সোমবার' },
  { day: 2, short: 'মঙ্গল', full: 'মঙ্গলবার' },
  { day: 3, short: 'বুধ', full: 'বুধবার' },
  { day: 4, short: 'বৃহঃ', full: 'বৃহস্পতিবার' },
  { day: 5, short: 'শুক্র', full: 'শুক্রবার' },
];

export const GREGORIAN_MONTHS_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export const BANGLA_MONTHS = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
];

export const HIJRI_MONTHS_BN = [
  'মহররম',
  'সফর',
  'রবিউল আউয়াল',
  'রবিউস সানি',
  'জমাদিউল আউয়াল',
  'জমাদিউস সানি',
  'রজব',
  'শাবান',
  'রমজান',
  'শাওয়াল',
  'জিলকদ',
  'জিলহজ',
];

export function toBanglaDigits(value) {
  return String(value ?? '').replace(/[0-9]/g, (d) => EN_TO_BN[d]);
}

export function toEnglishDigits(value) {
  return String(value ?? '').replace(/[০-৯]/g, (d) => BN_TO_EN[d]);
}

export function parseBanglaNumber(value, fallback = 0) {
  const cleaned = toEnglishDigits(value).replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : fallback;
}

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function formatISODate(date) {
  const y = date.getFullYear();
  const m = pad2(date.getMonth() + 1);
  const d = pad2(date.getDate());
  return `${y}-${m}-${d}`;
}

export function parseISODate(iso) {
  if (!iso || typeof iso !== 'string') return new Date();
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

export function startOfDay(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), 0, 0, 0, 0);
}

export function addDays(date, days) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return startOfDay(d);
}

export function isGregorianLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function getGreeting(date) {
  if (date.getDay() === 5) {
    return 'জুমা মোবারক, নাসির';
  }
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'শুভ সকাল, নাসির';
  if (hour >= 12 && hour < 15) return 'শুভ দুপুর, নাসির';
  if (hour >= 15 && hour < 18) return 'শুভ অপরাহ্ন, নাসির';
  if (hour >= 18 && hour < 20) return 'শুভ সন্ধ্যা, নাসির';
  return 'শুভ রাত্রি, নাসির';
}

export function formatGregorianBangla(date) {
  const weekday = WEEKDAYS_BN[date.getDay()];
  const day = toBanglaDigits(date.getDate());
  const month = GREGORIAN_MONTHS_BN[date.getMonth()];
  const year = toBanglaDigits(date.getFullYear());
  return `${weekday}, ${day} ${month} ${year}`;
}

export function formatShortGregorianBangla(iso) {
  const date = typeof iso === 'string' ? parseISODate(iso) : iso;
  return `${toBanglaDigits(date.getDate())} ${GREGORIAN_MONTHS_BN[date.getMonth()]}`;
}

/**
 * Official Bangladesh Bangla Calendar (Bangla Academy 2019 revision):
 * - Pohela Boishakh is always 14 April.
 * - Boishakh..Ashwin (months 0..5): 31 days each (186 days total)
 * - Kartik..Magh (months 6..9): 30 days each (120 days total)
 * - Falgun (month 10): 29 days, or 30 days if the Gregorian year containing Falgun is a leap year
 * - Chaitra (month 11): 30 days
 */
export function getBangladeshBanglaDate(date) {
  const gYear = date.getFullYear();
  const cur = startOfDay(date);
  const boishakhThisYear = new Date(gYear, 3, 14, 0, 0, 0, 0);

  let startGregYear;
  let bnYear;
  if (cur >= boishakhThisYear) {
    startGregYear = gYear;
    bnYear = gYear - 593;
  } else {
    startGregYear = gYear - 1;
    bnYear = gYear - 594;
  }

  const yearStart = new Date(startGregYear, 3, 14, 0, 0, 0, 0);
  // Use UTC midnight diff to avoid DST glitches
  const curUTC = Date.UTC(cur.getFullYear(), cur.getMonth(), cur.getDate());
  const startUTC = Date.UTC(yearStart.getFullYear(), yearStart.getMonth(), yearStart.getDate());
  let dayOffset = Math.floor((curUTC - startUTC) / 86400000);

  // Falgun falls in Feb/Mar of (startGregYear + 1)
  const falgunDays = isGregorianLeapYear(startGregYear + 1) ? 30 : 29;
  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, falgunDays, 30];

  let monthIndex = 0;
  while (monthIndex < 11 && dayOffset >= monthLengths[monthIndex]) {
    dayOffset -= monthLengths[monthIndex];
    monthIndex += 1;
  }

  const day = dayOffset + 1;
  const monthName = BANGLA_MONTHS[monthIndex];
  return {
    day,
    monthIndex,
    monthName,
    year: bnYear,
    formatted: `${toBanglaDigits(day)} ${monthName} ${toBanglaDigits(bnYear)}`,
  };
}

/**
 * Pure tabular (Kuwaiti) Hijri fallback algorithm so Hijri dates always work
 * identically offline even if a browser lacks islamic-umalqura Intl data.
 */
function gregorianToHijriTabular(date) {
  let day = date.getDate();
  let month = date.getMonth() + 1;
  let year = date.getFullYear();

  if (month < 3) {
    year -= 1;
    month += 12;
  }
  const a = Math.floor(year / 100);
  const b = 2 - a + Math.floor(a / 4);
  const jd =
    Math.floor(365.25 * (year + 4716)) +
    Math.floor(30.6001 * (month + 1)) +
    day +
    b -
    1524;

  const l0 = jd - 1948440 + 10632;
  const n = Math.floor((l0 - 1) / 10631);
  let l = l0 - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;

  const hMonth = Math.floor((24 * l) / 709);
  const hDay = l - Math.floor((709 * hMonth) / 24);
  const hYear = 30 * n + j - 30;

  return { day: hDay, month: hMonth, year: hYear };
}

export function getHijriDate(date, offsetDays = 0) {
  const clampedOffset = Math.max(-2, Math.min(2, Math.round(Number(offsetDays) || 0)));
  const adjusted = addDays(date, clampedOffset);

  let hDay;
  let hMonth;
  let hYear;

  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    const parts = fmt.formatToParts(adjusted);
    const dPart = Number(parts.find((p) => p.type === 'day')?.value);
    const mPart = Number(parts.find((p) => p.type === 'month')?.value);
    const yPart = Number(parts.find((p) => p.type === 'year')?.value);
    if (dPart >= 1 && dPart <= 30 && mPart >= 1 && mPart <= 12 && yPart >= 1300 && yPart <= 1600) {
      hDay = dPart;
      hMonth = mPart;
      hYear = yPart;
    }
  } catch {
    // Fallback below
  }

  if (!hDay) {
    const tab = gregorianToHijriTabular(adjusted);
    hDay = tab.day;
    hMonth = tab.month;
    hYear = tab.year;
  }

  const monthIndex = Math.max(0, Math.min(11, hMonth - 1));
  const monthName = HIJRI_MONTHS_BN[monthIndex];
  return {
    day: hDay,
    monthIndex,
    monthName,
    year: hYear,
    formatted: `${toBanglaDigits(hDay)} ${monthName} ${toBanglaDigits(hYear)}`,
  };
}

// Week starts Saturday (day === 6)
export function getWeekStartSaturday(date) {
  const d = startOfDay(date);
  const offset = (d.getDay() + 1) % 7; // Sat=0, Sun=1, ..., Fri=6
  return addDays(d, -offset);
}

export function getWeekEndFriday(date) {
  return addDays(getWeekStartSaturday(date), 6);
}

export function getDayPeriodKey(date) {
  return `D:${formatISODate(date)}`;
}

export function getWeekPeriodKey(date) {
  return `W:${formatISODate(getWeekStartSaturday(date))}`;
}

export function getMonthPeriodKey(date) {
  return `M:${date.getFullYear()}-${pad2(date.getMonth() + 1)}`;
}

export function getPeriodTypeForRepeat(repeat) {
  if (repeat === 'weekly') return 'week';
  if (repeat === 'monthly') return 'month';
  return 'day';
}

export function getPeriodKeyForTask(task, date) {
  const type = getPeriodTypeForRepeat(task.repeat);
  if (type === 'week') return getWeekPeriodKey(date);
  if (type === 'month') return getMonthPeriodKey(date);
  return getDayPeriodKey(date);
}

export function makeLogKey(taskId, periodKey) {
  return `${taskId}::${periodKey}`;
}

export function getPeriodDateRange(periodType, date) {
  const d = startOfDay(date);
  if (periodType === 'week') {
    const start = getWeekStartSaturday(d);
    const end = addDays(start, 6);
    return { start, end, startISO: formatISODate(start), endISO: formatISODate(end) };
  }
  if (periodType === 'month') {
    const start = new Date(d.getFullYear(), d.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(d.getFullYear(), d.getMonth() + 1, 0, 0, 0, 0, 0);
    return { start, end, startISO: formatISODate(start), endISO: formatISODate(end) };
  }
  return { start: d, end: d, startISO: formatISODate(d), endISO: formatISODate(d) };
}

export function listDatesInRange(start, end) {
  const out = [];
  let cur = startOfDay(start);
  const last = startOfDay(end);
  while (cur <= last) {
    out.push(cur);
    cur = addDays(cur, 1);
  }
  return out;
}

export function formatWeekRangeBangla(date) {
  const start = getWeekStartSaturday(date);
  const end = getWeekEndFriday(date);
  if (start.getMonth() === end.getMonth()) {
    return `${toBanglaDigits(start.getDate())}–${toBanglaDigits(end.getDate())} ${GREGORIAN_MONTHS_BN[end.getMonth()]}`;
  }
  return `${toBanglaDigits(start.getDate())} ${GREGORIAN_MONTHS_BN[start.getMonth()]} – ${toBanglaDigits(end.getDate())} ${GREGORIAN_MONTHS_BN[end.getMonth()]}`;
}

export function formatMonthYearBangla(year, monthIndex) {
  return `${GREGORIAN_MONTHS_BN[monthIndex]} ${toBanglaDigits(year)}`;
}
