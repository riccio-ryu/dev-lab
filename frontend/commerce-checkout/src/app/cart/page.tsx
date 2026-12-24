'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { fetchCart, patchQuantity, type Cart } from '@/lib/api'
import { formatPrice } from '@/lib/format'

const CART_QUANTITY = ['cart-quantity']

export default function CartPage() {
  const queryClient = useQueryClient()
  const cart = useQuery({ queryKey: ['cart'], queryFn: fetchCart })

  const changeQuantity = useMutation({
    mutationKey: CART_QUANTITY,
    mutationFn: ({ productId, quantity }: { productId: string; quantity: number }) =>
      patchQuantity(productId, quantity),

    // ① 요청 보내기 직전: 화면을 먼저 바꾸고, 되돌릴 값을 챙겨 둔다
    onMutate: async ({ productId, quantity }) => {
      await queryClient.cancelQueries({ queryKey: ['cart'] }) // 진행 중인 장바구니 조회가 덮어쓰지 않게
      const previous = queryClient.getQueryData<Cart>(['cart']) // 되돌릴 값
      queryClient.setQueryData<Cart>(
        ['cart'],
        (old) =>
          old && {
            ...old,
            lines: old.lines.map((l) => (l.productId === productId ? { ...l, quantity } : l)),
          },
      )
      return { previous } // ②의 세 번째 인자로 들어간다
    },

    // ② 서버가 거절하면: 챙겨 둔 값으로 되돌린다
    onError: (_error, _variables, context) => {
      if (context?.previous) queryClient.setQueryData(['cart'], context.previous)
    },

    // ③ 성공이든 실패든: 서버 값으로 다시 맞춘다
    // 연타 중에 앞선 요청이 끝날 때마다 다시 불러오면, 아직 응답 전인 낙관적 값이 잠깐 덮인다.
    // 마지막 요청이 끝날 때만 서버 값으로 맞춘다.
    onSettled: () => {
      if (queryClient.isMutating({ mutationKey: CART_QUANTITY }) === 1)
        return queryClient.invalidateQueries({ queryKey: ['cart'] })
    },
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
              <button
                disabled={line.quantity <= 1}
                onClick={() => changeQuantity.mutate({ productId: line.productId, quantity: line.quantity - 1 })}
              >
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
