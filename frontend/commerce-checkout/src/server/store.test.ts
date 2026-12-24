import { beforeEach, describe, expect, it } from 'vitest'
import { getStore, resetStore } from './store'

describe('store', () => {
  beforeEach(() => resetStore())

  it('getStore returns same instance', () => expect(getStore()).toBe(getStore()))

  it('seed: cart tshirt 1, socks 2, point 7000, coupons unused', () => {
    const store = getStore()
    expect([...store.cart]).toEqual([
      ['tshirt', 1],
      ['socks', 2],
    ])
    expect(store.ownedPoint).toBe(7000)
    expect([...store.coupons.values()].every((c) => !c.used)).toBe(true)
    expect(store.products.get('jeans')?.price).toBe(59000)
  })

  it('resetStore restores seed after changes', () => {
    const store = getStore()
    store.cart.set('jeans', 3)
    store.ownedPoint = 0
    store.coupons.get('FIX5000')!.used = true
    resetStore()
    const fresh = getStore()
    expect(fresh.cart.has('jeans')).toBe(false)
    expect(fresh.ownedPoint).toBe(7000)
    expect(fresh.coupons.get('FIX5000')!.used).toBe(false)
  })
})
