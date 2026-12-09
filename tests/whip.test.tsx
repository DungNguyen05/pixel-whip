import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

const BESIDE = (isWorking: boolean, floatRows = 20) =>
  ({
    plugin: 'pixel-whip',
    component: 'BesidePrompt',
    props: { maxColumns: 20, floatRows, floatColumns: 140, isWorking, view: {} },
  }) as const

const RUN = {
  command: 'whip',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 100 },
} as const

const engineDrawsNothing = (on: On) =>
  on('ui.render', ($, e) => {
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

test('at rest the two are drawn, with no words', async $ => {
  const ui = await $.ui.mount({ ...BESIDE(false), surface: 'desktop' })
  expect(await ui.find({ type: 'Client', key: 'whip' })).toBeDefined()
  expect((await ui.findAll({ type: 'Box', in: 'whip' })).length).toBeGreaterThan(30)
  expect(await ui.find({ type: 'Text', text: /DẠ DẠ/, in: 'whip' })).toBeUndefined()
  await ui.advance(4000)
  expect(await ui.find({ type: 'Text', text: 'CRACK!', in: 'whip' })).toBeUndefined()
  await ui.unmount()
})

test('while Claude works the boss lashes and yells', async $ => {
  const ui = await $.ui.mount({ ...BESIDE(true), surface: 'desktop' })
  expect(await ui.find({ type: 'Text', text: /NHANH LÊN/, in: 'whip' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /DẠ DẠ DẠ/, in: 'whip' })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: 'CRACK!', in: 'whip' })).toBeUndefined()

  // Just over a second in, the lash lands.
  await ui.advance(1100)
  expect(await ui.find({ type: 'Text', text: 'CRACK!', in: 'whip' })).toBeDefined()

  // Two lashes (4 s) later the boss yells something new.
  await ui.advance(2900)
  expect(await ui.find({ type: 'Text', text: /CHẠY TEST CHƯA/, in: 'whip' })).toBeDefined()
  await ui.unmount()
})

test('the drawing stays within the tree bounds', async $ => {
  const ui = await $.ui.mount({ ...BESIDE(true), surface: 'desktop' })
  for (let i = 0; i < 40; i++) {
    await ui.advance(50)
    expect((await ui.findAll({ type: 'Box', in: 'whip' })).length).toBeLessThan(700)
  }
  await ui.unmount()
})

test('the boss finds the message box beside him', async $ => {
  const ui = await $.ui.mount({ ...BESIDE(false), surface: 'desktop' })
  await ui.setBeneath([{ x: 20, y: 6, columns: 98, rows: 3, kind: 'interface' }])
  await ui.advance(100)
  expect((await ui.findAll({ type: 'Box', in: 'whip' })).length).toBeGreaterThan(30)
  await ui.unmount()
})

test('reduced motion holds a still frame', async $ => {
  const ui = await $.ui.mount({ ...BESIDE(true), surface: 'desktop' })
  await ui.setMotionReduced(true)
  const before = await ui.findAll({ type: 'Box', in: 'whip' })
  await ui.advance(2000)
  expect(await ui.findAll({ type: 'Box', in: 'whip' })).toEqual(before)
  await ui.unmount()
})

test('the terminal and a short window draw nothing', async ($, on) => {
  engineDrawsNothing(on)
  const terminal = await $.ui.mount({ ...BESIDE(true), surface: 'terminal' })
  expect(await terminal.find({ type: 'Client' })).toBeUndefined()
  await terminal.unmount()

  const short = await $.ui.mount({ ...BESIDE(true, 3), surface: 'desktop' })
  expect(await short.find({ type: 'Client' })).toBeUndefined()
  await short.unmount()
})

test('/whip off hides the scene and /whip on brings it back', async ($, on) => {
  engineDrawsNothing(on)
  mock.store(on)
  on('command.register', () => ({ value: { command: 'whip' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })

  const off = await $.command.run({ ...RUN, args: 'off' })
  expect(JSON.stringify(off)).toContain('off')
  const hidden = await $.ui.mount({ ...BESIDE(true), surface: 'desktop' })
  expect(await hidden.find({ type: 'Client' })).toBeUndefined()
  await hidden.unmount()

  await $.command.run({ ...RUN, args: 'on' })
  const shown = await $.ui.mount({ ...BESIDE(true), surface: 'desktop' })
  expect(await shown.find({ type: 'Client', key: 'whip' })).toBeDefined()
  await shown.unmount()
})

test('Claude never says OKAY, and a new answer comes with each lash', async $ => {
  const ui = await $.ui.mount({ ...BESIDE(true), surface: 'desktop' })
  const seen = new Set<string>()
  for (let lash = 0; lash < 6; lash++) {
    expect(await ui.find({ type: 'Text', text: /OKAY/, in: 'whip' })).toBeUndefined()
    const words = (await ui.findAll({ type: 'Text', in: 'whip' })).map(w => w.text).join('|')
    seen.add(words)
    await ui.advance(2000)
  }
  expect(seen.size).toBe(6)
  await ui.unmount()
})
