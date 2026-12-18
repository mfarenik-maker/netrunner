import { expect, test } from 'claude-code/testing'

// The engine checks every theme value (sound ranges, style ranges) before it
// reaches the hook below. A refused full look makes the mod fall back to one
// without style or sound, so the first set must be the full one.
test('session.start sets the full look, with style and sound', async ($, on) => {
  const sets: { style?: unknown; sound?: unknown }[] = []
  const logs: string[] = []
  on('command.register', () => ({ value: { command: 'netrun' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: undefined }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 50_000, window: 1_000_000, percent: 5 }, rateLimits: [], cost: { usd: 0 } },
  }))
  on('ui.log', (_, e) => {
    logs.push(e.text)
    return { value: undefined }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('theme.set', (_, e) => {
    sets.push(e)
    return { value: { isDrawn: true, requestId: 'theme' } }
  })

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  expect(logs).toEqual([])
  expect(sets.length).toBe(1)
  expect(sets[0]?.style !== undefined && sets[0]?.sound !== undefined).toBe(true)
})
