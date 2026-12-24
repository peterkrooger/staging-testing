import { daysBetween, isWeekendNight, nightsOf } from './dates.js'

const WEEKLY_NIGHTS = 7

function wholeCents(value, name) {
  if (!Number.isInteger(value) || value < 0) throw new TypeError(`${name} must be whole cents, got ${value}`)
  return value
}

/** Prices for one property, checked once so a bad setting fails early. */
export function priceList({ weekday, weekend, cleaning, weeklyDiscount = 0, taxRate = 0 }) {
  if (!(weeklyDiscount >= 0 && weeklyDiscount < 1)) throw new RangeError('weeklyDiscount must be from 0 up to 1')
  if (!(taxRate >= 0 && taxRate < 1)) throw new RangeError('taxRate must be from 0 up to 1')
  return Object.freeze({
    weekday: wholeCents(weekday, 'weekday'),
    weekend: wholeCents(weekend, 'weekend'),
    cleaning: wholeCents(cleaning, 'cleaning'),
    weeklyDiscount,
    taxRate,
  })
}

export function quote(stay, prices) {
  const nights = nightsOf(stay)
  const full = nights.reduce((sum, night) => sum + (isWeekendNight(night) ? prices.weekend : prices.weekday), 0)
  const discount = nights.length >= WEEKLY_NIGHTS ? Math.round(full * prices.weeklyDiscount) : 0
  const nightsTotal = full - discount
  const tax = Math.round((nightsTotal + prices.cleaning) * prices.taxRate)
  return {
    nights: nights.length,
    nightsTotal,
    discount,
    cleaning: prices.cleaning,
    tax,
    total: nightsTotal + prices.cleaning + tax,
  }
}

/** What goes back to the guest. `today` is the day the booking was cancelled. */
export function refund(stay, paid, { today, by }) {
  if (by === 'owner') return paid.total
  const days = daysBetween(today, stay.checkIn)
  if (days >= 14) return paid.total
  const share = days >= 7 ? 0.5 : 0
  const nightsBack = Math.round(paid.nightsTotal * share)
  const before = paid.nightsTotal + paid.cleaning
  const back = nightsBack + paid.cleaning
  // Tax goes back in the same proportion as what it was charged on.
  const taxBack = before === 0 ? 0 : Math.round((paid.tax * back) / before)
  return back + taxBack
}

export function formatCents(cents, currency = 'USD', locale = 'en-US') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(cents / 100)
}
