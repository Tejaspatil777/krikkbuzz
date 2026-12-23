import { it, expect } from 'vitest'
import { overs, runRate, bucketOf, points } from '../src/domain/rules'

it('formats overs and run rate', () => {
  expect(overs(27)).toBe('4.3')
  expect(runRate(45, 27)).toBe(10)
  expect(runRate(0, 0)).toBe(0)
})

it('buckets and scores predictions', () => {
  expect([5, 6, 10, 11].map(bucketOf)).toEqual(['0-5', '6-10', '6-10', '11+'])
  expect(points('6-10', 8)).toBe(10)
  expect(points('11+', 8)).toBe(3)
  expect(points('0-5', 14)).toBe(0)
})
