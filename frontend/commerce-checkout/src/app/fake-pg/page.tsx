import { FakePg } from './FakePg'

// 가짜 PG 결제창. 실제로는 PG사 도메인의 페이지다.
export default async function FakePgPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { orderId = '', amount = '0' } = await searchParams
  return <FakePg orderId={orderId} amount={Number(amount)} />
}
