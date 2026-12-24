'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { fetchCart, patchQuantity } from '@/lib/api'
import { formatPrice } from '@/lib/format'

export default function CartPage() {
  const queryClient = useQueryClient()
  const cart = useQuery({ queryKey: ['cart'], queryFn: fetchCart })

  const changeQuantity = useMutation({
    mutationFn: ({ productId, quantity }: { productId: string; quantity: number }) =>
      patchQuantity(productId, quantity),
    // ✍️ Task 6: onMutate(바로 바꾸고 이전 값 보관) / onError(되돌리기) / onSettled(다시 불러오기)
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
  })

  if (cart.isPending) return <p>불러오는 중…</p>
  if (cart.isError) return <p>장바구니를 불러오지 못했습니다: {cart.error.message}</p>

  const lines = cart.data.lines
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0)

  return (
    <main>
      <h1>장바구니</h1>
      {lines.length === 0 ? (
        <p>장바구니가 비었습니다.</p>
      ) : (
        <ul style={{ listStyle: 'none', padding: 0 }}>
          {lines.map((line) => (
            <li key={line.productId} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
              <span style={{ flex: 1 }}>
                {line.name} · {formatPrice(line.price)}
              </span>
              <button onClick={() => changeQuantity.mutate({ productId: line.productId, quantity: line.quantity - 1 })}>
                −
              </button>
              <span>{line.quantity}</span>
              <button onClick={() => changeQuantity.mutate({ productId: line.productId, quantity: line.quantity + 1 })}>
                +
              </button>
            </li>
          ))}
        </ul>
      )}
      {changeQuantity.isError && <p style={{ color: 'crimson' }}>{changeQuantity.error.message}</p>}
      <p>상품 합계: {formatPrice(subtotal)}</p>
      {lines.length > 0 && <Link href="/checkout">주문하기 →</Link>}
    </main>
  )
}
