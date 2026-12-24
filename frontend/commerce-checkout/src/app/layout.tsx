import type { ReactNode } from 'react'
import { Providers } from './providers'
import { ResetButton } from './ResetButton'

export const metadata = { title: '커머스 주문서 실험' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body style={{ fontFamily: 'system-ui, sans-serif', maxWidth: 480, margin: '40px auto', padding: '0 16px' }}>
        <Providers>
          <ResetButton />
          {children}
        </Providers>
      </body>
    </html>
  )
}
