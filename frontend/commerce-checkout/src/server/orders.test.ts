import { beforeEach, describe, expect, it } from 'vitest'
import type { Order } from '@/lib/types'
import { setQuantity } from './cart'
import { authorize, createOrder, getOrder } from './orders'
import { getStore, resetStore } from './store'

// 주문 생성(createOrder)은 ✍️ Task 4라서, 여기서는 READY 주문을 저장소에 직접 넣는다
function putReadyOrder(total = 38000): Order {
  const order: Order = {
    orderId: 'order_test',
    orderName: '티셔츠 외 1건',
    status: 'READY',
    breakdown: { subtotal: 35000, couponDiscount: 0, shippingFee: 3000, pointUsed: 0, total },
    couponCode: null,
    approvedAt: null,
  }
  getStore().orders.set(order.orderId, order)
  return order
}

beforeEach(() => resetStore())

describe('setQuantity', () => {
  it('11 → 400 OUT_OF_STOCK, cart unchanged', () => {
    const r = setQuantity(getStore(), 'tshirt', 11)
    expect(r.status).toBe(400)
    expect(r.body).toMatchObject({ code: 'OUT_OF_STOCK' })
    expect(getStore().cart.get('tshirt')).toBe(1)
  })

  it('0 / 1.5 → 400 INVALID_QUANTITY', () => {
    expect(setQuantity(getStore(), 'tshirt', 0).body).toMatchObject({ code: 'INVALID_QUANTITY' })
    expect(setQuantity(getStore(), 'tshirt', 1.5).body).toMatchObject({ code: 'INVALID_QUANTITY' })
  })

  it('3 → 200, cart updated', () => {
    expect(setQuantity(getStore(), 'jeans', 3).status).toBe(200)
    expect(getStore().cart.get('jeans')).toBe(3)
  })

  it('unknown product → 404', () => {
    expect(setQuantity(getStore(), 'hat', 1).status).toBe(404)
  })
})

describe('authorize', () => {
  it('success: issues paymentKey, redirectUrl has orderId, paymentKey, amount', () => {
    const order = putReadyOrder()
    const r = authorize(getStore(), { orderId: order.orderId, amount: 38000, result: 'success' })
    expect(r.status).toBe(200)
    const url = new URL((r.body as { redirectUrl: string }).redirectUrl, 'http://x')
    expect(url.pathname).toBe('/checkout/success')
    const paymentKey = url.searchParams.get('paymentKey')!
    expect(paymentKey).toMatch(/^pay_/)
    expect(url.searchParams.get('orderId')).toBe(order.orderId)
    expect(url.searchParams.get('amount')).toBe('38000')
    expect(getStore().payments.get(paymentKey)).toEqual({ orderId: order.orderId, amount: 38000 })
  })

  it('insufficient_balance: order FAILED, redirect to /checkout/fail, point and cart unchanged', () => {
    const order = putReadyOrder()
    const r = authorize(getStore(), { orderId: order.orderId, amount: 38000, result: 'insufficient_balance' })
    expect(r.status).toBe(200)
    expect((r.body as { redirectUrl: string }).redirectUrl).toBe(
      `/checkout/fail?code=INSUFFICIENT_BALANCE&orderId=${order.orderId}`,
    )
    expect(getStore().orders.get(order.orderId)!.status).toBe('FAILED')
    expect(getStore().ownedPoint).toBe(7000)
    expect(getStore().cart.get('tshirt')).toBe(1)
  })

  it('amount mismatch → 400 AMOUNT_MISMATCH', () => {
    const order = putReadyOrder()
    const r = authorize(getStore(), { orderId: order.orderId, amount: 100, result: 'success' })
    expect(r.status).toBe(400)
    expect(r.body).toMatchObject({ code: 'AMOUNT_MISMATCH' })
  })

  it('on PAID order → 409 ORDER_NOT_READY', () => {
    const order = putReadyOrder()
    order.status = 'PAID'
    const r = authorize(getStore(), { orderId: order.orderId, amount: 38000, result: 'success' })
    expect(r.status).toBe(409)
    expect(r.body).toMatchObject({ code: 'ORDER_NOT_READY' })
  })
})

describe('getOrder', () => {
  it('unknown → 404', () => expect(getOrder(getStore(), 'nope').status).toBe(404))
})

describe('✍️ createOrder (Task 4)', () => {
  // 처음 장바구니(티셔츠 1 + 양말 2)를 쿠폰·포인트 없이 주문하면 38,000원
  const input = { couponCode: null, point: 0, expectedTotal: 38000 }

  it('same key twice → same orderId, orders.size === 1', () => {
    const first = createOrder(getStore(), 'key-1', input)
    const second = createOrder(getStore(), 'key-1', input)
    expect(first.status).toBe(201)
    expect(second.body).toEqual(first.body)
    expect(getStore().orders.size).toBe(1)
  })

  it('same key, different point → 422 IDEMPOTENCY_KEY_REUSED', () => {
    createOrder(getStore(), 'key-1', input)
    const r = createOrder(getStore(), 'key-1', { ...input, point: 3000, expectedTotal: 35000 })
    expect(r.status).toBe(422)
    expect(r.body).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' })
  })

  it('wrong expectedTotal → 409 TOTAL_MISMATCH, no order created', () => {
    const r = createOrder(getStore(), 'key-1', { ...input, expectedTotal: 39000 })
    expect(r.status).toBe(409)
    expect(r.body).toMatchObject({ code: 'TOTAL_MISMATCH' })
    expect(getStore().orders.size).toBe(0)
  })

  it('different key → new order (2 orders)', () => {
    createOrder(getStore(), 'key-1', input)
    createOrder(getStore(), 'key-2', input)
    expect(getStore().orders.size).toBe(2)
  })

  it('empty cart → 400 EMPTY_CART', () => {
    getStore().cart.clear()
    const r = createOrder(getStore(), 'key-1', input)
    expect(r.status).toBe(400)
    expect(r.body).toMatchObject({ code: 'EMPTY_CART' })
  })

  it('does not deduct point on create', () => {
    // FIX5000 + 포인트 3,000 → 35,000 − 5,000 + 배송비 3,000 − 3,000
    const r = createOrder(getStore(), 'key-1', { couponCode: 'FIX5000', point: 3000, expectedTotal: 30000 })
    expect(r.status).toBe(201)
    expect(getStore().ownedPoint).toBe(7000)
    expect(getStore().coupons.get('FIX5000')!.used).toBe(false)
    expect(getStore().cart.get('tshirt')).toBe(1)
  })
})

describe('✍️ confirmPayment (Task 5)', () => {
  it.todo('Task 5 테스트를 여기에 쓴다')
})
