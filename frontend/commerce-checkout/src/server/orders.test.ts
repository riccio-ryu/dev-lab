import { beforeEach, describe, expect, it } from 'vitest'
import type { Order } from '@/lib/types'
import { setQuantity } from './cart'
import { authorize, getOrder } from './orders'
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
  it.todo('Task 4 테스트를 여기에 쓴다')
})

describe('✍️ confirmPayment (Task 5)', () => {
  it.todo('Task 5 테스트를 여기에 쓴다')
})
