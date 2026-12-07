import { describe, expect, it } from 'vitest'
import { assignVariant, newVisitorId, readVariant } from './variant'

const visitors = (n: number) => Array.from({ length: n }, (_, i) => `visitor-${i}`)

describe('assignVariant', () => {
  it('같은 방문자·실험이면 항상 같은 그룹', () => {
    expect(assignVariant('visitor-1', 'server-button')).toBe(assignVariant('visitor-1', 'server-button'))
  })

  it('A 또는 B만 나온다', () => {
    for (const id of visitors(100)) expect(['A', 'B']).toContain(assignVariant(id, 'server-button'))
  })

  it('방문자 10,000명이면 A 비율이 45~55%', () => {
    const a = visitors(10000).filter((id) => assignVariant(id, 'server-button') === 'A').length
    expect(a).toBeGreaterThanOrEqual(4500)
    expect(a).toBeLessThanOrEqual(5500)
  })

  it('실험이 다르면 같은 방문자도 다른 그룹이 될 수 있다', () => {
    const differ = visitors(1000).filter(
      (id) => assignVariant(id, 'server-button') !== assignVariant(id, 'client-button'),
    )
    expect(differ.length).toBeGreaterThan(0)
  })
})

describe('readVariant / newVisitorId', () => {
  it('readVariant: A/B만 통과, 조작된 값은 null', () => {
    expect(readVariant('A')).toBe('A')
    expect(readVariant('B')).toBe('B')
    expect(readVariant('C')).toBeNull()
    expect(readVariant('')).toBeNull()
    expect(readVariant(undefined)).toBeNull()
  })

  it('newVisitorId: 부를 때마다 다른 ID', () => {
    expect(newVisitorId()).not.toBe(newVisitorId())
  })
})
