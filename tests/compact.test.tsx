import { expect, test } from 'claude-code/testing'

type On = Parameters<Extract<Parameters<typeof test>[1], (...args: never[]) => unknown>>[1]

// Stubs shared by the tests: usage reports `tokens()`, played clips are recorded.
function stubs(on: On, tokens: () => number, saved?: unknown) {
  const played: string[] = []
  const logs: string[] = []
  const sets: { sound?: { cues?: Record<string, unknown> } }[] = []
  on('command.register', () => ({ value: { command: 'netrun' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('store.get', () => ({ value: saved }))
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: tokens(), window: 1_000_000, percent: 5 }, rateLimits: [], cost: { usd: 0 } },
  }))
  on('ui.log', (_, e) => {
    logs.push(e.text)
    return { value: undefined }
  })
  on('ui.toast', () => ({ value: undefined }))
  on('theme.set', (_, e) => {
    sets.push(e as never)
    return { value: { isDrawn: true, requestId: 'theme' } }
  })
  on('audio.play', (_, e) => {
    played.push(JSON.stringify(e.clip))
    return { value: undefined }
  })
  on('process.run', (_, e) => {
    played.push(JSON.stringify(e))
    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
  })
  return { played, logs, sets }
}

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

test('compaction plays the core-shutdown sound once', async ($, on) => {
  const { played } = stubs(on, () => 40_000)
  on('session.compact', (_, e) => ({ messages: e.messages }) as never)
  await $.session.start(START)
  await $.session.compact({ trigger: 'auto', messages: [{ role: 'user', text: 'hi', toolUses: [] }] } as never)
  expect(played.filter(p => p.includes('compact.wav')).length).toBe(1)
})

test('a big context drop plays it when the compact hook never ran', async ($, on) => {
  let tokens = 300_000
  const { played } = stubs(on, () => tokens)
  on('tool.call', () => ({ result: {} }))
  await $.session.start(START)
  tokens = 45_000
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(played.filter(p => p.includes('compact.wav')).length).toBe(1)
})

// With direct sound off the theme carries a shorter compact cue: the engine
// must accept its values, or the whole look falls back without sound.
test('with direct sound off, the theme takes the compact cue', async ($, on) => {
  const { logs, sets } = stubs(on, () => 40_000, { directSound: false })
  await $.session.start(START)
  expect(logs).toEqual([])
  expect(sets.length).toBe(1)
  expect(sets[0]?.sound?.cues?.compact !== undefined).toBe(true)
})
