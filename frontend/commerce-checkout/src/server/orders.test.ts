import { beforeEach, describe, expect, it } from 'vitest'
import type { Order } from '@/lib/types'
import { setQuantity } from './cart'
import { authorize, confirmPayment, createOrder, getOrder } from './orders'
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
  // ── 준비물 (그대로 쓰면 된다) ──
  // FIX5000 + 포인트 3,000으로 주문(30,000원)을 만들고 가짜 결제창에서 「결제 성공」까지 누른 상태
  function readyPayment() {
    const created = createOrder(getStore(), 'order-key', { couponCode: 'FIX5000', point: 3000, expectedTotal: 30000 })
      .body as { orderId: string; total: number }
    const auth = authorize(getStore(), { orderId: created.orderId, amount: created.total, result: 'success' }).body as {
      redirectUrl: string
    }
    const paymentKey = new URL(auth.redirectUrl, 'http://x').searchParams.get('paymentKey')!
    return { orderId: created.orderId, paymentKey, amount: created.total }
  }
  // ──

  it('success → PAID, cart empty, point deducted, coupon used', async () => {
    const p = readyPayment()
    const r = await confirmPayment(getStore(), 'confirm-1', p)
    expect(r.status).toBe(200)
    expect(getStore().orders.get(p.orderId)!.status).toBe('PAID')
    expect(getStore().cart.size).toBe(0)
    expect(getStore().ownedPoint).toBe(4000)
    expect(getStore().coupons.get('FIX5000')!.used).toBe(true)
  })

  it('same key again → same body, point deducted once', async () => {
    const p = readyPayment()
    const first = await confirmPayment(getStore(), 'confirm-1', p)
    const second = await confirmPayment(getStore(), 'confirm-1', p)
    expect(second.status).toBe(200)
    expect(second.body).toEqual(first.body)
    expect(getStore().ownedPoint).toBe(4000)
  })

  it('amount mismatch → 400, then correct request → 200', async () => {
    const p = readyPayment()
    // 같은 키로 금액만 고쳐서 보낸다(URL의 amount를 바꾼 경우)
    const bad = await confirmPayment(getStore(), 'confirm-1', { ...p, amount: p.amount - 1000 })
    expect(bad.status).toBe(400)
    expect(bad.body).toMatchObject({ code: 'AMOUNT_MISMATCH' })
    // 거절은 저장하지 않으므로, 같은 키로 올바르게 다시 보내면 승인된다
    const good = await confirmPayment(getStore(), 'confirm-1', p)
    expect(good.status).toBe(200)
  })

  it('wrong paymentKey → 400 INVALID_PAYMENT_KEY', async () => {
    const p = readyPayment()
    const r = await confirmPayment(getStore(), 'confirm-1', { ...p, paymentKey: 'pay_any' })
    expect(r.status).toBe(400)
    expect(r.body).toMatchObject({ code: 'INVALID_PAYMENT_KEY' })
  })

  it('FAILED order → 409 ORDER_NOT_READY', async () => {
    const created = createOrder(getStore(), 'order-key', { couponCode: null, point: 0, expectedTotal: 38000 }).body as {
      orderId: string
      total: number
    }
    authorize(getStore(), { orderId: created.orderId, amount: created.total, result: 'insufficient_balance' }) // 잔액 부족 → FAILED
    const r = await confirmPayment(getStore(), 'confirm-1', {
      orderId: created.orderId,
      paymentKey: 'pay_any',
      amount: created.total,
    })
    expect(r.status).toBe(409)
    expect(r.body).toMatchObject({ code: 'ORDER_NOT_READY' })
  })

  it('concurrent confirm → one 200, one 409 IN_PROGRESS, point deducted once', async () => {
    const p = readyPayment()
    // StrictMode에서 effect가 두 번 도는 상황: 같은 키로 거의 동시에 두 번
    const [a, b] = await Promise.all([
      confirmPayment(getStore(), 'confirm-1', p, { delayMs: 50 }),
      confirmPayment(getStore(), 'confirm-1', p, { delayMs: 50 }),
    ])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(getStore().ownedPoint).toBe(4000)
  })

  // ── 최종 리뷰에서 찾은 구멍 ──
  function readyPaymentFor(orderKey: string) {
    const created = createOrder(getStore(), orderKey, { couponCode: 'FIX5000', point: 3000, expectedTotal: 30000 })
      .body as { orderId: string; total: number }
    return { orderId: created.orderId, amount: created.total, paymentKey: authorizeOnce(created.orderId, created.total) }
  }
  function authorizeOnce(orderId: string, amount: number) {
    const auth = authorize(getStore(), { orderId, amount, result: 'success' }).body as { redirectUrl: string }
    return new URL(auth.redirectUrl, 'http://x').searchParams.get('paymentKey')!
  }

  it('second order with same coupon and points → 409 COUPON_USED, point not negative', async () => {
    const a = readyPaymentFor('order-key-a') // 결제창에서 성공만 누르고 아직 승인 전
    const b = readyPaymentFor('order-key-b')
    expect((await confirmPayment(getStore(), 'confirm-b', b)).status).toBe(200)

    const r = await confirmPayment(getStore(), 'confirm-a', a)
    expect(r.status).toBe(409)
    expect(r.body).toMatchObject({ code: 'COUPON_USED' })
    expect(getStore().ownedPoint).toBe(4000)
  })

  it('points spent by another order → 409 POINT_INSUFFICIENT', async () => {
    const create = (key: string) =>
      createOrder(getStore(), key, { couponCode: null, point: 7000, expectedTotal: 31000 }).body as {
        orderId: string
        total: number
      }
    const a = create('order-key-a')
    const b = create('order-key-b')
    const pa = { orderId: a.orderId, amount: a.total, paymentKey: authorizeOnce(a.orderId, a.total) }
    const pb = { orderId: b.orderId, amount: b.total, paymentKey: authorizeOnce(b.orderId, b.total) }
    expect((await confirmPayment(getStore(), 'confirm-b', pb)).status).toBe(200)

    const r = await confirmPayment(getStore(), 'confirm-a', pa)
    expect(r.status).toBe(409)
    expect(r.body).toMatchObject({ code: 'POINT_INSUFFICIENT' })
    expect(getStore().ownedPoint).toBe(0)
  })

  it('same order, two paymentKeys, different keys at once → one 200, one 409, point deducted once', async () => {
    const p = readyPaymentFor('order-key-a')
    const secondKey = authorizeOnce(p.orderId, p.amount) // 결제창에서 「결제 성공」을 한 번 더 눌렀다
    const [a, b] = await Promise.all([
      confirmPayment(getStore(), 'confirm-1', p, { delayMs: 50 }),
      confirmPayment(getStore(), 'confirm-2', { ...p, paymentKey: secondKey }, { delayMs: 50 }),
    ])
    expect([a.status, b.status].sort()).toEqual([200, 409])
    expect(getStore().ownedPoint).toBe(4000)
  })

  it('same key, different amount after done → 422 IDEMPOTENCY_KEY_REUSED', async () => {
    const p = readyPaymentFor('order-key-a')
    expect((await confirmPayment(getStore(), 'confirm-1', p)).status).toBe(200)
    const r = await confirmPayment(getStore(), 'confirm-1', { ...p, amount: 1000 })
    expect(r.status).toBe(422)
    expect(r.body).toMatchObject({ code: 'IDEMPOTENCY_KEY_REUSED' })
  })

  it('uses order total, not current cart', async () => {
    const p = readyPayment()
    // 주문을 만든 뒤 다른 탭에서 장바구니에 청바지를 담았다
    setQuantity(getStore(), 'jeans', 1)
    const r = await confirmPayment(getStore(), 'confirm-1', p)
    expect(r.status).toBe(200)
  })
})
