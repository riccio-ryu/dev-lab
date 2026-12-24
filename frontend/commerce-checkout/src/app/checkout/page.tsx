'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useState } from 'react'
import { fetchCart, postOrder } from '@/lib/api'
import { formatPrice } from '@/lib/format'
import { calculateTotal, PricingError } from '@/lib/pricing'
import { isTodoError } from '@/lib/todo'
import type { AmountBreakdown, CouponCode } from '@/lib/types'

const PRICING_MESSAGES: Record<string, string> = {
  COUPON_MIN_NOT_MET: '쿠폰 최소 주문 금액이 모자랍니다',
  COUPON_USED: '이미 사용한 쿠폰입니다',
  POINT_INVALID: '포인트는 0 이상의 정수로 입력하세요',
  POINT_EXCEEDS_OWNED: '보유 포인트보다 많이 쓸 수 없습니다',
  POINT_EXCEEDS_LIMIT: '최종 결제 금액은 100원 이상이어야 합니다',
}

export default function CheckoutPage() {
  const queryClient = useQueryClient()
  const cart = useQuery({ queryKey: ['cart'], queryFn: fetchCart })
  const [couponCode, setCouponCode] = useState<CouponCode | null>(null)
  const [point, setPoint] = useState(0)
  // 주문 생성 멱등성 키. 이 화면이 그려질 때 한 번 만든다(더블 클릭해도 같은 키)
  const [orderKey] = useState(() => crypto.randomUUID())

  const placeOrder = useMutation({
    mutationFn: (expectedTotal: number) => postOrder(orderKey, { couponCode, point, expectedTotal }),
    // 금액 불일치(다른 탭에서 장바구니 변경 등)면 최신 장바구니를 다시 불러와 금액을 새로 보여 준다
    onError: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    onSuccess: ({ orderId, total }) => {
      location.assign(`/fake-pg?${new URLSearchParams({ orderId, amount: String(total) })}`)
    },
  })

  if (cart.isPending) return <p>불러오는 중…</p>
  if (cart.isError) return <p>장바구니를 불러오지 못했습니다: {cart.error.message}</p>

  const { lines, ownedPoint, coupons } = cart.data
  const coupon = coupons.find((c) => c.code === couponCode) ?? null

  let breakdown: AmountBreakdown | null = null
  let pricingMessage = ''
  try {
    breakdown = calculateTotal(lines, coupon, point, ownedPoint)
  } catch (e) {
    if (e instanceof PricingError) pricingMessage = PRICING_MESSAGES[e.code] ?? e.code
    else if (isTodoError(e)) pricingMessage = '✍️ calculateTotal 미구현 (Task 3)'
    else throw e
  }

  // ✍️ Task 4: 요청 중이거나 이동 중이면 잠그기
  const locked = placeOrder.isPending || placeOrder.isSuccess

  return (
    <main>
      <h1>주문서</h1>
      <ul>
        {lines.map((l) => (
          <li key={l.productId}>
            {l.name} × {l.quantity}
          </li>
        ))}
      </ul>

      <label style={{ display: 'block', marginBottom: 8 }}>
        쿠폰{' '}
        <select value={couponCode ?? ''} onChange={(e) => setCouponCode((e.target.value || null) as CouponCode | null)}>
          <option value="">사용 안 함</option>
          {coupons.map((c) => (
            <option key={c.code} value={c.code} disabled={c.used}>
              {c.code} ({c.kind === 'fixed' ? formatPrice(c.value) : `${c.value}%`}, {formatPrice(c.minSubtotal)} 이상)
              {c.used ? ' - 사용됨' : ''}
            </option>
          ))}
        </select>
      </label>

      <label style={{ display: 'block', marginBottom: 8 }}>
        포인트 (보유 {ownedPoint.toLocaleString('ko-KR')}P){' '}
        <input type="number" value={point} onChange={(e) => setPoint(Number(e.target.value))} style={{ width: 100 }} />
      </label>

      {breakdown ? (
        <table>
          <tbody>
            <tr>
              <td>상품 합계</td>
              <td>{formatPrice(breakdown.subtotal)}</td>
            </tr>
            <tr>
              <td>쿠폰 할인</td>
              <td>−{formatPrice(breakdown.couponDiscount)}</td>
            </tr>
            <tr>
              <td>배송비</td>
              <td>{formatPrice(breakdown.shippingFee)}</td>
            </tr>
            <tr>
              <td>포인트</td>
              <td>−{formatPrice(breakdown.pointUsed)}</td>
            </tr>
            <tr>
              <th>결제 금액</th>
              <th>{formatPrice(breakdown.total)}</th>
            </tr>
          </tbody>
        </table>
      ) : (
        <p style={{ color: 'crimson' }}>{pricingMessage}</p>
      )}

      <button
        disabled={!breakdown || locked}
        onClick={() => breakdown && placeOrder.mutate(breakdown.total)}
        style={{ marginTop: 16, padding: '8px 16px' }}
      >
        {locked ? '결제 진행 중…' : '결제하기'}
      </button>
      {placeOrder.isError && <p style={{ color: 'crimson' }}>{placeOrder.error.message}</p>}
      <p>
        <Link href="/cart">← 장바구니</Link>
      </p>
    </main>
  )
}
