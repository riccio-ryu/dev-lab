import { describe, expect, it } from 'vitest'
import { conversionRate, zTest } from './stats'

describe('conversionRate', () => {
  it('클릭 ÷ 노출, 노출이 0이면 0', () => {
    expect(conversionRate(12, 100)).toBeCloseTo(0.12)
    expect(conversionRate(0, 0)).toBe(0)
  })
})

describe('zTest', () => {
  it('1,000명씩 10% vs 12%', () => {
    const r = zTest({ exposures: 1000, clicks: 100 }, { exposures: 1000, clicks: 120 })
    expect(r.z).toBeCloseTo(1.4293, 3)
    expect(r.p).toBeCloseTo(0.1529, 3)
  })

  it('B가 낮으면 z는 음수, p는 같다', () => {
    const r = zTest({ exposures: 1000, clicks: 120 }, { exposures: 1000, clicks: 100 })
    expect(r.z).toBeCloseTo(-1.4293, 3)
    expect(r.p).toBeCloseTo(0.1529, 3)
  })

  it('같은 차이라도 100명씩이면 p가 훨씬 크다', () => {
    const r = zTest({ exposures: 100, clicks: 10 }, { exposures: 100, clicks: 12 })
    expect(r.z).toBeCloseTo(0.452, 2)
    expect(r.p).toBeCloseTo(0.6513, 2)
  })

  it('10,000명씩이면 p < 0.001', () => {
    expect(zTest({ exposures: 10000, clicks: 1000 }, { exposures: 10000, clicks: 1200 }).p).toBeLessThan(0.001)
  })

  it('둘 다 0%면 z=0, p=1 (NaN 아님)', () => {
    expect(zTest({ exposures: 50, clicks: 0 }, { exposures: 50, clicks: 0 })).toEqual({ z: 0, p: 1 })
  })

  it('한쪽이라도 노출이 0명이면 z=0, p=1 (NaN 아님)', () => {
    expect(zTest({ exposures: 0, clicks: 0 }, { exposures: 0, clicks: 0 })).toEqual({ z: 0, p: 1 })
    expect(zTest({ exposures: 5, clicks: 0 }, { exposures: 0, clicks: 0 })).toEqual({ z: 0, p: 1 })
  })
})
