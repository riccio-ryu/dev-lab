'use client'

import { useEffect } from 'react'
import { BUTTON_LABEL, readBrowserCookie, VISITOR_COOKIE } from '@/lib/cookies'
import type { Variant } from '@/lib/events'

function send(experiment: string, variant: Variant, type: 'exposure' | 'click') {
  const visitorId = readBrowserCookie(VISITOR_COOKIE)
  if (!visitorId) return
  void fetch('/api/events', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ experiment, variant, type, visitorId }),
  })
}

export function BuyButton({ experiment, variant }: { experiment: string; variant: Variant | null }) {
  // 그룹이 정해진 뒤에만 노출을 보낸다. StrictMode로 두 번 와도 summarize가 방문자 한 명으로 센다
  useEffect(() => {
    if (variant) send(experiment, variant, 'exposure')
  }, [experiment, variant])

  return (
    <div>
      <button
        type="button"
        onClick={() => variant && send(experiment, variant, 'click')}
        style={{
          width: '100%',
          padding: '14px 0',
          fontSize: 18,
          fontWeight: 700,
          color: '#fff',
          background: '#ff6f0f',
          border: 0,
          borderRadius: 8,
          cursor: 'pointer',
        }}
      >
        {/* 그룹이 정해지기 전에는 A 문구 */}
        {BUTTON_LABEL[variant ?? 'A']}
      </button>
      <p style={{ fontSize: 12, color: '#888' }}>그룹: {variant ?? '정해지는 중'}</p>
    </div>
  )
}
