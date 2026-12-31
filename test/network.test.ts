import { describe, expect, it } from 'vitest'

describe('test sandbox', () => {
  it('T1 blocks real network calls', async () => {
    await expect(fetch('https://api.pocketsmith.com/v2/me')).rejects.toThrow()
  })
})
