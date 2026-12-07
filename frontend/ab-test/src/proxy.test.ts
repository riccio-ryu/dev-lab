import { NextRequest } from 'next/server'
import { describe, expect, it } from 'vitest'
import { proxy } from './proxy'

const setCookies = (cookie: string, url = 'http://localhost/server') =>
  proxy(new NextRequest(url, { headers: { cookie } }))
    .headers.getSetCookie()
    .join(' | ')

describe('proxy', () => {
  it('쿠키가 없으면 visitor_id와 ab_server를 심는다', () => {
    const set = setCookies('')
    expect(set).toMatch(/visitor_id=[0-9a-f-]{36}/)
    expect(set).toMatch(/ab_server=[AB]/)
  })

  it('조작된 ab_server=C는 다시 정한다', () => {
    expect(setCookies('visitor_id=x; ab_server=C')).toMatch(/ab_server=B/)
  })

  it('visitor_id가 빈 값이면 새 ID를 만들어 저장한다', () => {
    expect(setCookies('visitor_id=; ab_server=A')).toMatch(/visitor_id=[0-9a-f-]{36}/)
  })

  it('쿠키가 다 있으면 아무것도 심지 않는다', () => {
    expect(setCookies('visitor_id=x; ab_server=B')).toBe('')
  })
})
