import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { Calendar } from './calendar.js'
import { addDays, daysBetween, isWeekendNight, nightsOf } from './dates.js'
import { BookingDesk } from './desk.js'
import { formatCents, priceList, quote, refund } from './prices.js'
import { Waitlist } from './waitlist.js'

const prices = priceList({ weekday: 12000, weekend: 16000, cleaning: 6000, weeklyDiscount: 0.1, taxRate: 0.08 })
const noTax = priceList({ weekday: 12000, weekend: 16000, cleaning: 6000 })
const HOUR = 60 * 60 * 1000

describe('dates', () => {
  it('adds days across months, years and leap days', () => {
    assert.equal(addDays('2027-01-31', 1), '2027-02-01')
    assert.equal(addDays('2027-12-31', 1), '2028-01-01')
    assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  })
  it('counts nights across a clock change', () => {
    assert.equal(daysBetween('2027-03-13', '2027-03-15'), 2)
  })
  it('leaves the check-out day out of the nights', () => {
    assert.deepEqual(nightsOf({ checkIn: '2027-03-01', checkOut: '2027-03-03' }), ['2027-03-01', '2027-03-02'])
  })
  it('knows weekend nights', () => {
    assert.equal(isWeekendNight('2027-03-05'), true)
    assert.equal(isWeekendNight('2027-03-07'), false)
  })
  it('refuses something that is not a day', () => {
    assert.throws(() => addDays('2027-02-30', 1), /Not a real day/)
    assert.throws(() => addDays('soon', 1), /Not a day/)
  })
})

describe('calendar', () => {
  const stay = { id: 'a', guest: 'Ann', checkIn: '2027-03-01', checkOut: '2027-03-05' }
  it('books free days and refuses taken ones', () => {
    const calendar = new Calendar()
    assert.equal(calendar.add(stay).ok, true)
    assert.equal(calendar.add({ ...stay, id: 'b', checkIn: '2027-03-03', checkOut: '2027-03-08' }).problem, 'taken')
    assert.equal(calendar.add({ ...stay, id: 'c', checkIn: '2027-03-10', checkOut: '2027-03-12' }).ok, true)
  })
  it('frees the days of a cancelled stay', () => {
    const calendar = new Calendar()
    calendar.add(stay)
    calendar.cancel('a', 'guest')
    assert.equal(calendar.add({ ...stay, id: 'b' }).ok, true)
  })
  it('keeps the old days when a move is refused', () => {
    const calendar = new Calendar()
    calendar.add(stay)
    calendar.add({ ...stay, id: 'b', checkIn: '2027-03-10', checkOut: '2027-03-12' })
    assert.equal(calendar.move('b', '2027-03-02', '2027-03-04').problem, 'taken')
    assert.equal(calendar.get('b').checkIn, '2027-03-10')
  })
  it('will not block days somebody booked', () => {
    const calendar = new Calendar()
    calendar.add(stay)
    assert.equal(calendar.block('2027-03-02', '2027-03-03', 'paint').problem, 'taken')
  })
  it('limits how long a stay is', () => {
    const calendar = new Calendar()
    assert.equal(calendar.add({ ...stay, checkOut: '2027-03-01' }).problem, 'too_short')
    assert.equal(calendar.add({ ...stay, checkOut: '2027-04-05' }).problem, 'too_long')
  })
  it('lists the nights nobody has', () => {
    const calendar = new Calendar()
    calendar.add(stay)
    assert.deepEqual(calendar.freeNights('2027-03-04', '2027-03-07'), ['2027-03-05', '2027-03-06'])
  })
})

describe('prices', () => {
  it('charges each night its own price, and cleaning once', () => {
    assert.equal(quote({ checkIn: '2027-03-01', checkOut: '2027-03-03' }, noTax).total, 30000)
    assert.equal(quote({ checkIn: '2027-03-05', checkOut: '2027-03-07' }, noTax).total, 38000)
  })
  it('gives the weekly discount on the nights only', () => {
    const q = quote({ checkIn: '2027-03-01', checkOut: '2027-03-08' }, prices)
    assert.equal(q.discount, 9200)
    assert.equal(q.cleaning, 6000)
  })
  it('refunds by how long before check-in it is', () => {
    const stay = { checkIn: '2027-03-20', checkOut: '2027-03-22' }
    const paid = quote(stay, noTax)
    assert.equal(refund(stay, paid, { today: '2027-03-01', by: 'guest' }), paid.total)
    assert.equal(refund(stay, paid, { today: '2027-03-10', by: 'guest' }), paid.nightsTotal / 2 + 6000)
    assert.equal(refund(stay, paid, { today: '2027-03-18', by: 'guest' }), 6000)
    assert.equal(refund(stay, paid, { today: '2027-03-18', by: 'owner' }), paid.total)
  })
  it('refuses prices that are not whole cents', () => {
    assert.throws(() => priceList({ weekday: 120.5, weekend: 1, cleaning: 1 }), /whole cents/)
  })
  it('writes cents as money', () => {
    assert.equal(formatCents(12050), '$120.50')
  })
})

describe('waiting list', () => {
  const want = { guest: 'Bo', checkIn: '2027-03-01', checkOut: '2027-03-03' }
  it('offers days to somebody they suit', () => {
    const list = new Waitlist()
    list.join(want, 0)
    assert.equal(list.offer({ checkIn: '2027-03-01', checkOut: '2027-03-05' }, HOUR).guest, 'Bo')
    assert.equal(list.offer({ checkIn: '2027-03-02', checkOut: '2027-03-05' }, HOUR), null)
  })
  it('closes an offer after a day', () => {
    const list = new Waitlist()
    list.join(want, 0)
    list.offer(want, 0)
    assert.equal(list.accept('Bo', 25 * HOUR).problem, 'no_offer')
    assert.equal(list.expire(25 * HOUR).length, 1)
  })
  it('will not add the same wish twice', () => {
    const list = new Waitlist()
    list.join(want, 0)
    assert.equal(list.join(want, HOUR).problem, 'already_waiting')
  })
})

describe('desk', () => {
  it('offers a cancelled stay to the waiting list and books it when accepted', () => {
    const sent = []
    const desk = new BookingDesk({ prices, notify: (m) => sent.push(m.type) })
    const { stay } = desk.book({ guest: 'Ann', checkIn: '2027-03-01', checkOut: '2027-03-03' })
    desk.waitlist.join({ guest: 'Bo', checkIn: '2027-03-01', checkOut: '2027-03-03' }, 0)
    const done = desk.cancel(stay.id, { by: 'guest', today: '2027-02-01', now: HOUR })
    assert.equal(done.offer.guest, 'Bo')
    assert.equal(desk.acceptOffer('Bo', 2 * HOUR).ok, true)
    assert.deepEqual(sent, ['booked', 'cancelled', 'offer', 'booked'])
  })
})
