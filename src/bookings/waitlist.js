import { daysBetween } from './dates.js'

const OFFER_MS = 24 * 60 * 60 * 1000

/**
 * People waiting for days that are taken. `now` is passed in everywhere, so nothing here
 * depends on the computer's clock.
 */
export class Waitlist {
  #waiting = []
  #offers = new Map()

  join({ guest, checkIn, checkOut }, now) {
    if (daysBetween(checkIn, checkOut) < 1) return { ok: false, problem: 'too_short' }
    const same = this.#waiting.find((w) => w.guest === guest && w.checkIn === checkIn && w.checkOut === checkOut)
    if (same) return { ok: false, problem: 'already_waiting' }
    this.#waiting.push({ guest, checkIn, checkOut, joinedAt: now })
    return { ok: true, place: this.#waiting.length }
  }

  leave(guest) {
    const before = this.#waiting.length
    this.#waiting = this.#waiting.filter((w) => w.guest !== guest)
    this.#offers.delete(guest)
    return before - this.#waiting.length
  }

  /** The open offer a guest has, if it is still good. */
  offerFor(guest, now) {
    const offer = this.#offers.get(guest)
    return offer && offer.expiresAt > now ? { ...offer } : null
  }

  /** Offer free days to the next person they suit. */
  offer(free, now) {
    const fits = this.#waiting
      .filter((w) => w.checkIn >= free.checkIn && w.checkOut <= free.checkOut)
      .filter((w) => !this.offerFor(w.guest, now))
      .filter((w) => !w.passedAt || w.passedAt < now)
      .sort((a, b) => b.joinedAt - a.joinedAt)
    const next = fits[0]
    if (!next) return null
    const offer = { guest: next.guest, checkIn: next.checkIn, checkOut: next.checkOut, expiresAt: now + OFFER_MS }
    this.#offers.set(next.guest, offer)
    return { ...offer }
  }

  /** The guest says yes: they stop waiting for these days and keep waiting for any others. */
  accept(guest, now) {
    const offer = this.offerFor(guest, now)
    if (!offer) return { ok: false, problem: 'no_offer' }
    this.#offers.delete(guest)
    this.#waiting = this.#waiting.filter(
      (w) => !(w.guest === guest && w.checkIn === offer.checkIn && w.checkOut === offer.checkOut),
    )
    return { ok: true, stay: { guest, checkIn: offer.checkIn, checkOut: offer.checkOut } }
  }

  /** Close offers that ran out. Those people leave the list for the days they let go. */
  expire(now) {
    const closed = []
    for (const [guest, offer] of this.#offers) {
      if (offer.expiresAt > now) continue
      this.#offers.delete(guest)
      this.#waiting = this.#waiting.filter(
        (w) => !(w.guest === guest && w.checkIn === offer.checkIn && w.checkOut === offer.checkOut),
      )
      closed.push({ ...offer })
    }
    return closed
  }

  get waiting() {
    return this.#waiting.map((w) => ({ ...w }))
  }
}
