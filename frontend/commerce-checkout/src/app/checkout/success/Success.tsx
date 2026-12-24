'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ApiError, fetchOrder, postConfirm } from '@/lib/api'
import { getConfirmKey } from '@/lib/confirmKey'
import { formatPrice } from '@/lib/format'
import { isTodoError } from '@/lib/todo'

const CLIENT_TIMEOUT_MS = 5000

type Props = { orderId: string; paymentKey: string; amount: number; scenario?: string }

export function Success({ orderId, paymentKey, amount, scenario }: Props) {
  const queryClient = useQueryClient()
  const [waiting, setWaiting] = useState(false) // 타임아웃 뒤 「확인 중」

  const confirm = useMutation({
    mutationFn: () =>
      postConfirm(
        getConfirmKey({ orderId, paymentKey }),
        { orderId, paymentKey, amount },
        { scenario, signal: AbortSignal.timeout(CLIENT_TIMEOUT_MS) },
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['cart'] }),
    onError: (e) => {
      // 서버가 아직 처리 중이다: 응답이 늦거나(타임아웃), 같은 키의 요청이 처리 중(409 IN_PROGRESS, 처리 중 새로고침).
      // 실패가 아니므로 새로 승인을 보내지 않고 주문 상태를 조회한다.
      const stillProcessing = e.name === 'TimeoutError' || (e instanceof ApiError && e.code === 'IN_PROGRESS')
      if (stillProcessing) setWaiting(true)
    },
  })

  // 개발 모드(StrictMode)에서는 이 effect가 두 번 돌아 승인 요청이 두 번 나간다.
  // 막지 않고 그대로 둔다: 서버가 같은 키로 두 번 와도 한 번만 승인하는지 보는 실험(시나리오 4).
  useEffect(() => {
    confirm.mutate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const order = useQuery({
    queryKey: ['order', orderId],
    queryFn: () => fetchOrder(orderId),
    enabled: waiting,
    // 결과가 정해졌거나(PAID·FAILED) 조회가 실패하면(초기화 뒤 404 등) 멈춘다
    refetchInterval: (q) =>
      q.state.status === 'error' || q.state.data?.status === 'PAID' || q.state.data?.status === 'FAILED' ? false : 2000,
  })

  useEffect(() => {
    if (order.data?.status === 'PAID') queryClient.invalidateQueries({ queryKey: ['cart'] })
  }, [order.data?.status, queryClient])

  const paid = confirm.data ?? (order.data?.status === 'PAID' ? order.data : null)
  // 금액은 주소창(amount)이 아니라 서버가 승인한 값으로 보여 준다. 주소창 값은 사용자가 고칠 수 있다(시나리오 5)
  const paidTotal = paid && ('total' in paid ? paid.total : paid.breakdown.total)

  return (
    <main>
      <h1>결제 결과</h1>
      {paid ? (
        <>
          <p style={{ fontSize: 20 }}>✅ 결제 완료 · {formatPrice(paidTotal ?? 0)}</p>
          <p>주문번호 {orderId}</p>
          {'approvedAt' in paid && paid.approvedAt && <p>승인 시각 {new Date(paid.approvedAt).toLocaleString('ko-KR')}</p>}
        </>
      ) : waiting && order.data?.status === 'FAILED' ? (
        <p style={{ color: 'crimson' }}>결제가 승인되지 않았습니다.</p>
      ) : waiting && order.isError ? (
        <p style={{ color: 'crimson' }}>주문 상태를 확인하지 못했습니다: {order.error.message}</p>
      ) : waiting ? (
        <p>⏳ 결제 확인 중… (응답이 늦어 주문 상태를 조회하고 있습니다)</p>
      ) : confirm.isError ? (
        <p style={{ color: 'crimson' }}>
          {isTodoError(confirm.error) ? '✍️ getConfirmKey 미구현 (Task 5)' : `승인 실패: ${confirm.error.message}`}
        </p>
      ) : (
        <p>승인 요청 중…</p>
      )}
      <p>
        <Link href="/cart">장바구니로</Link>
      </p>
    </main>
  )
}
