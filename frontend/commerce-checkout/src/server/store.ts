import type { ApiResult, Coupon, CouponCode, Order, Product, ProductId } from '@/lib/types'

// 가짜 서버의 "DB". 서버 메모리에 있어서 브라우저를 새로고침해도 남는다.
export type Store = {
  products: Map<ProductId, Product>
  cart: Map<ProductId, number> // 상품별 수량
  ownedPoint: number
  coupons: Map<CouponCode, Coupon>
  orders: Map<string, Order>
  payments: Map<string, { orderId: string; amount: number }> // paymentKey → 승인 대기 중인 결제
  orderKeys: Map<string, { fingerprint: string; result: ApiResult }> // 주문 생성 멱등성 키
  confirmKeys: Map<string, { state: 'processing' } | { state: 'done'; fingerprint: string; result: ApiResult }> // 승인 멱등성 키
}

function createSeed(): Store {
  return {
    products: new Map<ProductId, Product>([
      ['tshirt', { id: 'tshirt', name: '티셔츠', price: 29000 }],
      ['jeans', { id: 'jeans', name: '청바지', price: 59000 }],
      ['socks', { id: 'socks', name: '양말', price: 3000 }],
    ]),
    cart: new Map<ProductId, number>([
      ['tshirt', 1],
      ['socks', 2],
    ]),
    ownedPoint: 7000,
    coupons: new Map<CouponCode, Coupon>([
      ['FIX5000', { code: 'FIX5000', kind: 'fixed', value: 5000, minSubtotal: 30000, maxDiscount: null, used: false }],
      ['RATE10', { code: 'RATE10', kind: 'rate', value: 10, minSubtotal: 50000, maxDiscount: 10000, used: false }],
    ]),
    orders: new Map(),
    payments: new Map(),
    orderKeys: new Map(),
    confirmKeys: new Map(),
  }
}

// next dev는 코드를 고치면 모듈을 다시 불러온다. 모듈 변수에 두면 그때마다 저장소가 비므로 globalThis에 둔다.
const g = globalThis as typeof globalThis & { __checkoutStore?: Store }

export function getStore(): Store {
  g.__checkoutStore ??= createSeed()
  return g.__checkoutStore
}

export function resetStore(): void {
  g.__checkoutStore = createSeed()
}
