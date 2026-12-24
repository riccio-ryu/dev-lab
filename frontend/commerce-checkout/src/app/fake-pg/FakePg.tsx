'use client'

import { useMutation, useQuery } from '@tanstack/react-query'
import { fetchOrder, postAuthorize } from '@/lib/api'
import { formatPrice } from '@/lib/format'

export function FakePg({ orderId, amount }: { orderId: string; amount: number }) {
  const order = useQuery({ queryKey: ['order', orderId], queryFn: () => fetchOrder(orderId) })
  const pay = useMutation({
    mutationFn: (result: 'success' | 'insufficient_balance') => postAuthorize({ orderId, amount, result }),
    onSuccess: ({ redirectUrl }) => location.assign(redirectUrl),
  })

  return (
    <main style={{ border: '2px solid #3182f6', borderRadius: 12, padding: 24 }}>
      <p style={{ fontSize: 12, color: '#3182f6' }}>가짜 PG 결제창</p>
      <h1>{order.data?.orderName ?? '…'}</h1>
      <p style={{ fontSize: 24 }}>{formatPrice(amount)}</p>
      <div style={{ display: 'flex', gap: 8 }}>
        <button disabled={pay.isPending} onClick={() => pay.mutate('success')}>결제 성공</button>
        <button disabled={pay.isPending} onClick={() => pay.mutate('insufficient_balance')}>잔액 부족</button>
        <button onClick={() => location.assign('/checkout')}>창 닫기</button>
      </div>
      {pay.isError && <p style={{ color: 'crimson' }}>{pay.error.message}</p>}
    </main>
  )
}
