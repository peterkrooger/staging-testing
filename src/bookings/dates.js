// Plain days, no clock times. Everything is worked out in UTC so a daylight saving change can't
// add or drop a night.

const DAY_MS = 24 * 60 * 60 * 1000
const SHAPE = /^\d{4}-\d{2}-\d{2}$/

export function toTime(day) {
  if (typeof day !== 'string' || !SHAPE.test(day)) throw new TypeError(`Not a day: ${day}`)
  const time = Date.parse(`${day}T00:00:00Z`)
  if (Number.isNaN(time) || toDay(time) !== day) throw new TypeError(`Not a real day: ${day}`)
  return time
}

export function toDay(time) {
  return new Date(time).toISOString().slice(0, 10)
}

export function addDays(day, count) {
  return toDay(toTime(day) + count * DAY_MS)
}

export function daysBetween(from, to) {
  return Math.round((toTime(to) - toTime(from)) / DAY_MS)
}

/** Every night of a stay: the check-out day is not one of them. */
export function nightsOf(stay) {
  const nights = []
  for (let day = stay.checkIn; day < stay.checkOut; day = addDays(day, 1)) nights.push(day)
  return nights
}

export function isWeekendNight(day) {
  const weekday = new Date(toTime(day)).getUTCDay()
  return weekday === 5 || weekday === 6
}
