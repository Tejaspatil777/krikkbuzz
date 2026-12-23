import { it, expect } from 'vitest'
import { createHub } from '../src/realtime/hub'

it('replays missed balls in order, then sends live ones', () => {
  const hub = createHub()
  for (let seq = 1; seq <= 5; seq++) hub.publish({ type: 'ball', seq })
  const got: number[] = []
  hub.join({ send: (d) => got.push(JSON.parse(d).seq) }, 2)
  hub.publish({ type: 'ball', seq: 6 })
  expect(got).toEqual([3, 4, 5, 6])
})
