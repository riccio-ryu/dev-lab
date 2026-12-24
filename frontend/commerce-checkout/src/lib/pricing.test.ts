import { describe, expect, it } from 'vitest'
import { calculateTotal, PricingError } from './pricing'
import type { CartLine, Coupon } from './types'

// ── 준비물 (그대로 쓰면 된다) ─────────────────────────────
const tshirt = (quantity: number): CartLine => ({ productId: 'tshirt', name: '티셔츠', price: 29000, quantity })
const jeans = (quantity: number): CartLine => ({ productId: 'jeans', name: '청바지', price: 59000, quantity })
const socks = (quantity: number): CartLine => ({ productId: 'socks', name: '양말', price: 3000, quantity })

const FIX5000: Coupon = {
  code: 'FIX5000',
  kind: 'fixed',
  value: 5000,
  minSubtotal: 30000,
  maxDiscount: null,
  used: false,
}
const RATE10: Coupon = { code: 'RATE10', kind: 'rate', value: 10, minSubtotal: 50000, maxDiscount: 10000, used: false }
const OWNED = 7000 // 보유 포인트

// 던진 PricingError의 code를 돌려준다. 안 던지면 undefined
function codeOf(run: () => unknown): string | undefined {
  try {
    run()
  } catch (e) {
    return e instanceof PricingError ? e.code : 'NOT_PRICING_ERROR'
  }
  return undefined
}
// ─────────────────────────────────────────────────────────

describe('calculateTotal', () => {
  it('상품 합계와 배송비: 티셔츠 1 + 양말 2', () => {
    const r = calculateTotal([tshirt(1), socks(2)], null, 0, OWNED)
    expect(r.subtotal).toBe(35000)
    expect(r.shippingFee).toBe(3000)
    expect(r.total).toBe(38000)
  })

  it('배송비 경계: 할인 후 50,000원이면 무료 (티셔츠 1 + 양말 7)', () => {
    const r = calculateTotal([tshirt(1), socks(7)], null, 0, OWNED)
    expect(r.subtotal).toBe(50000)
    expect(r.shippingFee).toBe(0)
    expect(r.total).toBe(50000)
  })

  it('배송비는 쿠폰 할인 "후" 금액으로 판단한다 (티셔츠 1 + 양말 7 + FIX5000)', () => {
    const r = calculateTotal([tshirt(1), socks(7)], FIX5000, 0, OWNED)
    expect(r.couponDiscount).toBe(5000)
    expect(r.shippingFee).toBe(3000)
    expect(r.total).toBe(48000)
  })

  it('FIX5000: 상품 합계 30,000원 미만이면 COUPON_MIN_NOT_MET (티셔츠 1)', () => {
    expect(codeOf(() => calculateTotal([tshirt(1)], FIX5000, 0, OWNED))).toBe('COUPON_MIN_NOT_MET')
  })

  it('RATE10: 10% 원 단위 내림 (청바지 1 + 양말 1)', () => {
    const r = calculateTotal([jeans(1), socks(1)], RATE10, 0, OWNED)
    expect(r.couponDiscount).toBe(6200)
    expect(r.shippingFee).toBe(0)
    expect(r.total).toBe(55800)
  })

  it('RATE10: 최대 10,000원까지만 할인 (청바지 2)', () => {
    const r = calculateTotal([jeans(2)], RATE10, 0, OWNED)
    expect(r.couponDiscount).toBe(10000)
  })

  it('이미 사용한 쿠폰이면 COUPON_USED', () => {
    const used: Coupon = { ...FIX5000, used: true }
    expect(codeOf(() => calculateTotal([tshirt(1), socks(2)], used, 0, OWNED))).toBe('COUPON_USED')
  })

  it('포인트 3,000 사용 (티셔츠 1 + 양말 2)', () => {
    const r = calculateTotal([tshirt(1), socks(2)], null, 3000, OWNED)
    expect(r.pointUsed).toBe(3000)
    expect(r.total).toBe(35000)
  })

  it('포인트가 음수이거나 소수면 POINT_INVALID', () => {
    expect(codeOf(() => calculateTotal([tshirt(1), socks(2)], null, -1000, OWNED))).toBe('POINT_INVALID')
    expect(codeOf(() => calculateTotal([tshirt(1), socks(2)], null, 3000.5, OWNED))).toBe('POINT_INVALID')
  })

  it('보유 포인트보다 많으면 POINT_EXCEEDS_OWNED (7,001)', () => {
    expect(codeOf(() => calculateTotal([tshirt(1), socks(2)], null, 7001, OWNED))).toBe('POINT_EXCEEDS_OWNED')
  })

  it('최종 결제 금액은 최소 100원 (양말 1: 3,000 + 배송비 3,000)', () => {
    const r = calculateTotal([socks(1)], null, 5900, OWNED)
    expect(r.total).toBe(100)
    expect(codeOf(() => calculateTotal([socks(1)], null, 6000, OWNED))).toBe('POINT_EXCEEDS_LIMIT')
  })
})
