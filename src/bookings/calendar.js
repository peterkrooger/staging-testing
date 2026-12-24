import { addDays, daysBetween, nightsOf, toTime } from './dates.js'

export const MIN_NIGHTS = 1
export const MAX_NIGHTS = 30

/** Do two stays need the property at the same time? */
export function overlaps(a, b) {
  return a.checkIn <= b.checkOut && b.checkIn <= a.checkOut
}

export class Calendar {
  #stays = new Map()
  #blocks = []

  constructor({ stays = [], blocks = [] } = {}) {
    for (const stay of stays) this.#stays.set(stay.id, { ...stay })
    this.#blocks = blocks.map((block) => ({ ...block }))
  }

  get size() {
    return this.#stays.size
  }

  get(id) {
    const stay = this.#stays.get(id)
    return stay ? { ...stay } : null
  }

  /** Why a stay can't be booked, or null when it can. */
  problemWith(stay) {
    toTime(stay.checkIn)
    toTime(stay.checkOut)
    const nights = daysBetween(stay.checkIn, stay.checkOut)
    if (nights < MIN_NIGHTS) return 'too_short'
    if (nights > MAX_NIGHTS) return 'too_long'
    if (this.#blocks.some((block) => overlaps(block, stay))) return 'blocked'
    for (const other of this.#stays.values()) {
      if (other.id !== stay.id && other.status !== 'cancelled' && overlaps(other, stay)) return 'taken'
    }
    return null
  }

  add(stay) {
    if (this.#stays.has(stay.id)) return { ok: false, problem: 'duplicate' }
    const problem = this.problemWith(stay)
    if (problem) return { ok: false, problem }
    const saved = { ...stay, status: 'booked' }
    this.#stays.set(stay.id, saved)
    return { ok: true, stay: { ...saved } }
  }

  /** Move a stay to other days. It keeps its old days if the new ones aren't free. */
  move(id, checkIn, checkOut) {
    const stay = this.#stays.get(id)
    if (!stay || stay.status === 'cancelled') return { ok: false, problem: 'not_found' }
    const moved = { ...stay, checkIn, checkOut }
    const problem = this.problemWith(moved)
    if (problem) return { ok: false, problem }
    this.#stays.set(id, moved)
    return { ok: true, stay: { ...moved } }
  }

  cancel(id, by) {
    const stay = this.#stays.get(id)
    if (!stay || stay.status === 'cancelled') return { ok: false, problem: 'not_found' }
    const cancelled = { ...stay, status: 'cancelled', cancelledBy: by }
    this.#stays.set(id, cancelled)
    return { ok: true, stay: { ...cancelled } }
  }

  block(checkIn, checkOut, reason) {
    const block = { checkIn, checkOut, reason }
    if (daysBetween(checkIn, checkOut) < 1) return { ok: false, problem: 'too_short' }
    for (const stay of this.#stays.values()) {
      if (stay.status !== 'cancelled' && overlaps(stay, block)) return { ok: false, problem: 'taken' }
    }
    this.#blocks.push(block)
    return { ok: true, block: { ...block } }
  }

  /** Nights nobody has, between two days. For the calendar people see. */
  freeNights(from, to) {
    const used = new Set()
    for (const stay of this.#stays.values()) {
      if (stay.status !== 'cancelled') for (const night of nightsOf(stay)) used.add(night)
    }
    for (const block of this.#blocks) for (const night of nightsOf(block)) used.add(night)
    const free = []
    for (let day = from; day < to; day = addDays(day, 1)) if (!used.has(day)) free.push(day)
    return free
  }
}
