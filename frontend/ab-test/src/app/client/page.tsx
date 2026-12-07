'use client'

import { useEffect, useState } from 'react'
import { EXPERIMENTS, readBrowserCookie, VISITOR_COOKIE, writeBrowserCookie } from '@/lib/cookies'
import type { Variant } from '@/lib/events'
import { assignVariant, readVariant } from '@/lib/variant'
import { BuyButton } from '../BuyButton'
import { Product } from '../Product'

// 클라이언트 분기: 일단 기본 문구(A)로 그린 뒤, 화면이 뜬 다음 useEffect에서 그룹을 정한다 → B면 깜빡인다
export default function ClientPage() {
  const [variant, setVariant] = useState<Variant | null>(null)

  useEffect(() => {
    const { name, cookie } = EXPERIMENTS.client
    let next = readVariant(readBrowserCookie(cookie))
    if (next === null) {
      const visitorId = readBrowserCookie(VISITOR_COOKIE) // proxy.ts가 심어 둔다
      if (!visitorId) return
      next = assignVariant(visitorId, name)
      writeBrowserCookie(cookie, next)
    }
    setVariant(next)
  }, [])

  return (
    <Product title="클라이언트 분기 (useEffect)">
      <BuyButton experiment={EXPERIMENTS.client.name} variant={variant} />
    </Product>
  )
}
