import Link from 'next/link'

const MESSAGES: Record<string, string> = {
  INSUFFICIENT_BALANCE: '잔액이 부족해 결제하지 못했습니다.',
}

export default async function FailPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { code = '', orderId = '' } = await searchParams
  return (
    <main>
      <h1>결제 실패</h1>
      <p>{MESSAGES[code] ?? `결제에 실패했습니다(${code}).`}</p>
      <p style={{ fontSize: 12, color: '#666' }}>주문번호 {orderId} · 장바구니와 포인트는 그대로입니다.</p>
      <Link href="/cart">← 장바구니로 돌아가기</Link>
    </main>
  )
}
