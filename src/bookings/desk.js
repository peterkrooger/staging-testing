import { Calendar } from './calendar.js'
import { quote, refund } from './prices.js'
import { Waitlist } from './waitlist.js'

let nextId = 1
const newId = () => `stay-${nextId++}`

/** Ties the calendar, the prices and the waiting list together for one property. */
export class BookingDesk {
  constructor({ prices, calendar = new Calendar(), waitlist = new Waitlist(), notify = () => {} }) {
    this.prices = prices
    this.calendar = calendar
    this.waitlist = waitlist
    this.notify = notify
    this.payments = new Map()
  }

  book({ guest, checkIn, checkOut }) {
    const added = this.calendar.add({ id: newId(), guest, checkIn, checkOut })
    if (!added.ok) return added
    const price = quote(added.stay, this.prices)
    this.payments.set(added.stay.id, price)
    this.notify({ type: 'booked', guest, stay: added.stay, total: price.total })
    return { ok: true, stay: added.stay, price }
  }

  cancel(id, { by, today, now }) {
    const result = this.calendar.cancel(id, by)
    if (!result.ok) return result
    const amount = refund(result.stay, this.payments.get(id), { today, by })
    this.notify({ type: 'cancelled', guest: result.stay.guest, stay: result.stay, refund: amount })
    const offer = this.waitlist.offer(result.stay, now)
    if (offer) this.notify({ type: 'offer', guest: offer.guest, offer })
    return { ok: true, refund: amount, offer }
  }

  acceptOffer(guest, now) {
    const accepted = this.waitlist.accept(guest, now)
    if (!accepted.ok) return accepted
    return this.book(accepted.stay)
  }

  /** Run now and then: offers that ran out go to the next person. */
  tick(now) {
    const passedOn = []
    for (const old of this.waitlist.expire(now)) {
      const offer = this.waitlist.offer(old, now)
      if (offer) {
        this.notify({ type: 'offer', guest: offer.guest, offer })
        passedOn.push(offer)
      }
    }
    return passedOn
  }
}
