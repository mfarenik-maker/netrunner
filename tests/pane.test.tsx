import { expect, test } from 'claude-code/testing'

const PANE = {
  plugin: 'netrunner',
  component: 'Pane',
  requestId: 'netrun-control',
  surface: 'desktop',
  props: {
    title: 'Netrunner',
    isFocused: false,
    bodyColumns: 48,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 40 },
    view: {},
  },
} as const

test('the control pane draws its meter, switches and test buttons', async ($, on) => {
  const ui = await $.ui.mount(PANE)
  expect((await ui.find({ type: 'Text', text: /NET \/\/ CONTROL/ }))?.text).toBe('NET // CONTROL')
  expect((await ui.find({ type: 'Text', text: /Direct sound/ }))?.text).toBe('Direct sound (backup player)')
  expect((await ui.find({ type: 'Button', key: 'test-send' })) !== undefined).toBe(true)
  expect((await ui.find({ type: 'Button', key: 'toggle-glow' })) !== undefined).toBe(true)
  await ui.unmount()
})

test('the status row shows the level and a Controls button', async ($, on) => {
  const ui = await $.ui.mount({
    plugin: 'netrunner',
    component: 'AbovePrompt',
    surface: 'desktop',
    props: { hasSurvey: false, bodyColumns: 80 },
  } as never)
  expect((await ui.find({ type: 'Text', text: /NET \/\/ / }))?.text?.includes('TEAL')).toBe(true)
  expect((await ui.find({ type: 'Button', key: 'netrun-open' })) !== undefined).toBe(true)
  await ui.unmount()
})

test('a test button plays the send sound', async ($, on) => {
  const played: string[] = []
  on('audio.play', (_, e) => {
    played.push(JSON.stringify(e.clip))
    return { value: undefined }
  })
  on('process.run', (_, e) => {
    played.push(JSON.stringify(e))
    return { value: { exitCode: 0, stdout: '', stderr: '' } } as never
  })
  on('ui.toast', () => ({ value: undefined }))
  const ui = await $.ui.mount(PANE)
  await ui.press({ key: 'test-send' })
  expect(played.length).toBe(1)
  expect(played[0]?.includes('send.wav')).toBe(true)
  await ui.unmount()
})
