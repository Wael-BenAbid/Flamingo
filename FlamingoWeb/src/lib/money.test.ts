import { describe, it, expect } from 'vitest'
import {
  dtToMillimes,
  millimesToDt,
  formatMillimes,
  formatMillimes2Dec,
  addMillimes,
  multiplyMillimes,
  calculateDiscountAmount,
  applyDiscount,
  unitPriceToMillimes,
  lineTotalMillimes,
  orderTotalFromLines,
  calculateEntryTotal,
  millimesEqual,
  ALLOWED_DISCOUNT_PERCENTS,
  isValidDiscountPercent
} from './money'

describe('Money utilities', () => {
  describe('dtToMillimes', () => {
    it('converts DT to millimes correctly', () => {
      expect(dtToMillimes(1)).toBe(1000)
      expect(dtToMillimes(12.345)).toBe(12345)
      expect(dtToMillimes(0.5)).toBe(500)
      expect(dtToMillimes(0)).toBe(0)
      expect(dtToMillimes(-10)).toBe(-10000)
    })

    it('handles string input', () => {
      expect(dtToMillimes('12.345')).toBe(12345)
      expect(dtToMillimes('0.5')).toBe(500)
      expect(dtToMillimes('invalid')).toBe(0)
    })
  })

  describe('millimesToDt', () => {
    it('converts millimes to DT correctly', () => {
      expect(millimesToDt(1000)).toBe(1)
      expect(millimesToDt(12345)).toBe(12.345)
      expect(millimesToDt(500)).toBe(0.5)
      expect(millimesToDt(0)).toBe(0)
      expect(millimesToDt(-10000)).toBe(-10)
    })

    it('respects scale parameter', () => {
      expect(millimesToDt(12345, 2)).toBe(12.35)
      expect(millimesToDt(12345, 4)).toBe(12.345)
    })
  })

  describe('formatMillimes', () => {
    it('formats millimes as DT with 3 decimals', () => {
      expect(formatMillimes(1000)).toMatch(/1.?000 DT/)
      expect(formatMillimes(12345)).toMatch(/12.?345 DT/)
    })
  })

  describe('formatMillimes2Dec', () => {
    it('formats millimes as DT with 2 decimals', () => {
      expect(formatMillimes2Dec(1000)).toMatch(/1.?00 DT/)
      expect(formatMillimes2Dec(12345)).toMatch(/12.?35 DT/)
    })
  })

  describe('addMillimes', () => {
    it('adds multiple amounts', () => {
      expect(addMillimes(1000, 2000, 500)).toBe(3500)
      expect(addMillimes(1000, -500)).toBe(1000) // negative clamped to 0
      expect(addMillimes()).toBe(0)
    })
  })

  describe('multiplyMillimes', () => {
    it('multiplies millimes by quantity', () => {
      expect(multiplyMillimes(1000, 2)).toBe(2000)
      expect(multiplyMillimes(500, 3)).toBe(1500)
      expect(multiplyMillimes(1000, 0)).toBe(0)
      expect(multiplyMillimes(1000, -5)).toBe(0) // negative quantity clamped to 0
    })
  })

  describe('calculateDiscountAmount', () => {
    it('calculates discount correctly', () => {
      expect(calculateDiscountAmount(10000, 10)).toBe(1000) // 10% of 10000
      expect(calculateDiscountAmount(10000, 20)).toBe(2000) // 20% of 10000
      expect(calculateDiscountAmount(10000, 15)).toBe(1500) // 15% of 10000
      expect(calculateDiscountAmount(10000, 5)).toBe(500) // 5% of 10000
      expect(calculateDiscountAmount(10000, 0)).toBe(0)
      expect(calculateDiscountAmount(10000, -5)).toBe(0)
    })

    it('rounds correctly', () => {
      // 1000 * 15 / 100 = 150 exactly
      expect(calculateDiscountAmount(10000, 15)).toBe(1500)
      // 3333 * 10 / 100 = 333.3 -> 333
      expect(calculateDiscountAmount(3333, 10)).toBe(333)
    })
  })

  describe('applyDiscount', () => {
    it('applies discount correctly', () => {
      const result = applyDiscount(10000, 10)
      expect(result.discountAmount).toBe(1000)
      expect(result.finalTotal).toBe(9000)
    })

    it('handles 0% discount', () => {
      const result = applyDiscount(10000, 0)
      expect(result.discountAmount).toBe(0)
      expect(result.finalTotal).toBe(10000)
    })
  })

  describe('lineTotalMillimes', () => {
    it('calculates line total correctly', () => {
      expect(lineTotalMillimes(1000, 2)).toBe(2000)
      expect(lineTotalMillimes(500, 3)).toBe(1500)
      expect(lineTotalMillimes(1000, 0)).toBe(0)
    })
  })

  describe('orderTotalFromLines', () => {
    it('calculates order total from lines', () => {
      const lines = [
        { unitPriceMillimes: 1000, quantity: 2 },
        { unitPriceMillimes: 500, quantity: 3 }
      ]
      expect(orderTotalFromLines(lines)).toBe(3500) // 2000 + 1500
    })

    it('handles empty lines', () => {
      expect(orderTotalFromLines([])).toBe(0)
    })
  })

  describe('calculateEntryTotal', () => {
    it('calculates entry total correctly', () => {
      // 2 adults * 1000 + 1 child * 500 = 2500
      expect(calculateEntryTotal(2, 1, 1000, 500)).toBe(2500)
      // 1 adult * 1000 + 0 children = 1000
      expect(calculateEntryTotal(1, 0, 1000, 500)).toBe(1000)
      // 0 adults, 2 children * 500 = 1000
      expect(calculateEntryTotal(0, 2, 1000, 500)).toBe(1000)
    })
  })

  describe('millimesEqual', () => {
    it('compares with default tolerance', () => {
      expect(millimesEqual(1000, 1000)).toBe(true)
      expect(millimesEqual(1000, 1001)).toBe(true) // within 1
      expect(millimesEqual(1000, 1002)).toBe(false)
    })

    it('respects custom tolerance', () => {
      expect(millimesEqual(1000, 1005, 5)).toBe(true)
      expect(millimesEqual(1000, 1006, 5)).toBe(false)
    })
  })

  describe('ALLOWED_DISCOUNT_PERCENTS', () => {
    it('contains expected values', () => {
      expect(ALLOWED_DISCOUNT_PERCENTS).toEqual([0, 5, 10, 15, 20])
    })
  })

  describe('isValidDiscountPercent', () => {
    it('validates allowed percentages', () => {
      expect(isValidDiscountPercent(0)).toBe(true)
      expect(isValidDiscountPercent(5)).toBe(true)
      expect(isValidDiscountPercent(10)).toBe(true)
      expect(isValidDiscountPercent(15)).toBe(true)
      expect(isValidDiscountPercent(20)).toBe(true)
    })

    it('rejects invalid percentages', () => {
      expect(isValidDiscountPercent(1)).toBe(false)
      expect(isValidDiscountPercent(7)).toBe(false)
      expect(isValidDiscountPercent(25)).toBe(false)
      expect(isValidDiscountPercent(-5)).toBe(false)
    })
  })
})