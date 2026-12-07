import type { ReactNode } from 'react'

export function Product({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main>
      <p style={{ fontSize: 12, color: '#888' }}>{title}</p>
      <div style={{ height: 240, background: '#eee', borderRadius: 8, display: 'grid', placeItems: 'center' }}>
        상품 사진
      </div>
      <h1 style={{ fontSize: 20 }}>무선 이어폰 프로</h1>
      <p style={{ fontSize: 22, fontWeight: 700 }}>129,000원</p>
      {children}
    </main>
  )
}
