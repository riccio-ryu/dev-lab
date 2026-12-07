import { cookies } from 'next/headers'
import { EXPERIMENTS } from '@/lib/cookies'
import { readVariant } from '@/lib/variant'
import { BuyButton } from '../BuyButton'
import { Product } from '../Product'

// proxy.ts가 요청 단계에서 정해 둔 그룹을 읽어, 처음부터 맞는 문구로 그린다 → 깜빡임 없음
export default async function ServerPage() {
  const variant = readVariant((await cookies()).get(EXPERIMENTS.server.cookie)?.value)
  return (
    <Product title="서버 분기 (proxy.ts)">
      <BuyButton experiment={EXPERIMENTS.server.name} variant={variant} />
    </Product>
  )
}
