import type { ApiResult, CartLine, Coupon, ProductId } from '@/lib/types'
import { fail } from './errors'
import type { Store } from './store'

export const MAX_QUANTITY = 10

export function cartLines(store: Store): CartLine[] {
  return [...store.cart].map(([productId, quantity]) => {
    const product = store.products.get(productId)!
    return { productId, name: product.name, price: product.price, quantity }
  })
}

export function getCart(store: Store): { lines: CartLine[]; ownedPoint: number; coupons: Coupon[] } {
  return {
    lines: cartLines(store),
    ownedPoint: store.ownedPoint,
    coupons: [...store.coupons.values()].map((c) => ({ ...c })),
  }
}

export function setQuantity(store: Store, productId: string, quantity: number): ApiResult {
  if (!store.products.has(productId as ProductId)) return fail(404, 'PRODUCT_NOT_FOUND', '없는 상품입니다')
  if (!Number.isInteger(quantity) || quantity < 1) return fail(400, 'INVALID_QUANTITY', '수량은 1 이상의 정수입니다')
  // 낙관적 업데이트 되돌리기(✍️ Task 6)를 보려고 일부러 만든 실패
  if (quantity > MAX_QUANTITY) return fail(400, 'OUT_OF_STOCK', `재고 부족: 최대 ${MAX_QUANTITY}개까지 담을 수 있습니다`)
  store.cart.set(productId as ProductId, quantity)
  return { status: 200, body: getCart(store) }
}
