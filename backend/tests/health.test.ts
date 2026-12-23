import { it, expect } from 'vitest'
import { buildApp } from '../src/app'

it('reports health', async () => {
  const res = await buildApp().inject({ method: 'GET', url: '/api/health' })
  expect(res.statusCode).toBe(200)
  expect(res.json()).toEqual({ status: 'ok' })
})
