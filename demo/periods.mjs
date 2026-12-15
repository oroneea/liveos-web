const MODES = ['day', 'week', 'month']
const MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
]
const MONTHS_NOMINATIVE = [
  'Январь',
  'Февраль',
  'Март',
  'Апрель',
  'Май',
  'Июнь',
  'Июль',
  'Август',
  'Сентябрь',
  'Октябрь',
  'Ноябрь',
  'Декабрь',
]

export const PERIOD_MODES = Object.freeze([...MODES])

/**
 * Build the inclusive ISO date range and Russian label for a period.
 *
 * Weeks always run Monday through Sunday. Months always cover the full
 * calendar month, regardless of the anchor day.
 *
 * @param {"day" | "week" | "month"} mode
 * @param {string} anchor ISO date (YYYY-MM-DD)
 */
export function periodFor(mode, anchor) {
  assertMode(mode)
  const date = assertIsoDate(anchor)

  if (mode === 'day') {
    return {
      mode,
      anchor: date,
      start: date,
      end: date,
      label: formatDay(date),
    }
  }

  const parts = parseIsoDate(date)

  if (mode === 'week') {
    const weekday = weekdayIndex(date)
    const offset = (weekday + 6) % 7
    const start = addDays(date, -offset)
    const end = addDays(start, 6)
    return {
      mode,
      anchor: date,
      start,
      end,
      label: formatWeek(start, end),
    }
  }

  const start = formatIsoDate(parts.year, parts.month, 1)
  const end = formatIsoDate(
    parts.year,
    parts.month,
    daysInMonth(parts.year, parts.month),
  )
  return {
    mode,
    anchor: date,
    start,
    end,
    label: `${MONTHS_NOMINATIVE[parts.month - 1]} ${parts.year}`,
  }
}

/**
 * Move to the previous/next period.
 *
 * Day shifts by one day, week by seven days, and month by one calendar month.
 * A month anchor is returned as the first day of the destination month so
 * navigation never overflows a shorter month.
 *
 * @param {"day" | "week" | "month"} mode
 * @param {string} anchor ISO date (YYYY-MM-DD)
 * @param {number} amount signed number of periods to move
 */
export function shiftPeriod(mode, anchor, amount) {
  assertMode(mode)
  const date = assertIsoDate(anchor)
  if (!Number.isSafeInteger(amount)) {
    throw new TypeError('amount must be a safe integer')
  }

  if (mode === 'day') {
    return addDays(date, amount)
  }
  if (mode === 'week') {
    const days = amount * 7
    if (!Number.isSafeInteger(days)) {
      throw new RangeError('period shift exceeds the safe integer range')
    }
    return addDays(date, days)
  }

  const {year, month} = parseIsoDate(date)
  const monthIndex = year * 12 + (month - 1) + amount
  if (!Number.isSafeInteger(monthIndex)) {
    throw new RangeError('period shift exceeds the safe integer range')
  }
  const targetYear = Math.floor(monthIndex / 12)
  const targetMonth = monthIndex - targetYear * 12 + 1
  return formatIsoDate(targetYear, targetMonth, 1)
}

/** @param {string} date ISO date */
export function isDateInPeriod(date, period) {
  const value = assertIsoDate(date)
  const {start, end} = assertPeriod(period)
  return value >= start && value <= end
}

/**
 * Return transactions whose date falls inside the inclusive period range.
 * Input order is preserved; transfers are kept like any other transaction.
 *
 * @param {Array<{date: string}>} transactions
 * @param {{start: string, end: string}} period
 */
export function transactionsInPeriod(transactions, period) {
  if (!Array.isArray(transactions)) {
    throw new TypeError('transactions must be an array')
  }
  const {start, end} = assertPeriod(period)

  return transactions.filter((transaction, index) => {
    if (
      typeof transaction !== 'object' ||
      transaction === null ||
      Array.isArray(transaction)
    ) {
      throw new TypeError(`transactions[${index}] must be an object`)
    }
    const date = assertIsoDate(transaction.date, `transactions[${index}].date`)
    return date >= start && date <= end
  })
}

function assertMode(mode) {
  if (!MODES.includes(mode)) {
    throw new TypeError('mode must be "day", "week", or "month"')
  }
}

function assertPeriod(period) {
  if (
    typeof period !== 'object' ||
    period === null ||
    Array.isArray(period)
  ) {
    throw new TypeError('period must be an object')
  }
  const start = assertIsoDate(period.start, 'period.start')
  const end = assertIsoDate(period.end, 'period.end')
  if (start > end) {
    throw new RangeError('period.start must not be after period.end')
  }
  return {start, end}
}

function assertIsoDate(value, label = 'date') {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RangeError(`${label} must be an ISO date (YYYY-MM-DD)`)
  }
  const parts = parseIsoDate(value)
  if (
    parts.month < 1 ||
    parts.month > 12 ||
    parts.day < 1 ||
    parts.day > daysInMonth(parts.year, parts.month)
  ) {
    throw new RangeError(`${label} is not a valid calendar date`)
  }
  return value
}

function parseIsoDate(value) {
  return {
    year: Number(value.slice(0, 4)),
    month: Number(value.slice(5, 7)),
    day: Number(value.slice(8, 10)),
  }
}

function formatIsoDate(year, month, day) {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function weekdayIndex(date) {
  const {year, month, day} = parseIsoDate(date)
  return utcDate(year, month, day).getUTCDay()
}

function addDays(date, amount) {
  const {year, month, day} = parseIsoDate(date)
  const value = utcDate(year, month, day)
  value.setUTCDate(value.getUTCDate() + amount)
  return formatIsoDate(
    value.getUTCFullYear(),
    value.getUTCMonth() + 1,
    value.getUTCDate(),
  )
}

function utcDate(year, month, day) {
  const value = new Date(0)
  value.setUTCHours(0, 0, 0, 0)
  value.setUTCFullYear(year, month - 1, day)
  return value
}

function daysInMonth(year, month) {
  const isLeapYear =
    year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  return [
    31,
    isLeapYear ? 29 : 28,
    31,
    30,
    31,
    30,
    31,
    31,
    30,
    31,
    30,
    31,
  ][month - 1]
}

function formatDay(date) {
  const {year, month, day} = parseIsoDate(date)
  return `${day} ${MONTHS_GENITIVE[month - 1]} ${year}`
}

function formatWeek(start, end) {
  const from = parseIsoDate(start)
  const to = parseIsoDate(end)

  if (from.year === to.year && from.month === to.month) {
    return `${from.day}–${to.day} ${MONTHS_GENITIVE[from.month - 1]} ${from.year}`
  }
  if (from.year === to.year) {
    return `${from.day} ${MONTHS_GENITIVE[from.month - 1]} – ${to.day} ${MONTHS_GENITIVE[to.month - 1]} ${from.year}`
  }
  return `${from.day} ${MONTHS_GENITIVE[from.month - 1]} ${from.year} – ${to.day} ${MONTHS_GENITIVE[to.month - 1]} ${to.year}`
}
