import { Success } from './Success'

export default async function SuccessPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const { orderId = '', paymentKey = '', amount = '0', scenario } = await searchParams
  return <Success orderId={orderId} paymentKey={paymentKey} amount={Number(amount)} scenario={scenario} />
}
