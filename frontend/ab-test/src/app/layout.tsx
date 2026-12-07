import type { ReactNode } from 'react'

export const metadata = { title: 'A/B 테스트 실험' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 480, margin: '40px auto', padding: '0 16px' }}>
        {children}
      </body>
    </html>
  )
}
