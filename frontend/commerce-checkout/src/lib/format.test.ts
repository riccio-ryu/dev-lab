import { describe, expect, it } from 'vitest'
import { formatPrice } from './format'

describe('formatPrice', () => {
  it('formats with comma and 원', () => expect(formatPrice(35000)).toBe('35,000원'))
  it('rounds -0.4 to 0원, not -0원', () => expect(formatPrice(-0.4)).toBe('0원'))
  it('throws on NaN', () => expect(() => formatPrice(NaN)).toThrow(TypeError))
})
