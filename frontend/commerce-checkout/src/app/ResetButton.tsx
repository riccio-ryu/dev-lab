'use client'

import { useQueryClient } from '@tanstack/react-query'
import { postReset } from '@/lib/api'

export function ResetButton() {
  const queryClient = useQueryClient()
  return (
    <button
      style={{ position: 'fixed', top: 8, right: 8, fontSize: 12 }}
      onClick={async () => {
        await postReset()
        queryClient.clear()
        location.assign('/cart')
      }}
    >
      초기화
    </button>
  )
}
