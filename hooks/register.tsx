import type { EngineInterface, Register } from 'claude-code'

// The scene drawn by ./whip.tsx spans the chat pane: rows above the message
// box for the whip and the words, and rows beside it, where Claude (left)
// and the boss (right) stand in the gutters.
const ABOVE = 6
const BESIDE = 3

// Whether the scene shows, kept in the mod's store: one switch for every
// session on this machine.
const ENABLED = 'enabled'

// The switch as stored: undefined where the store cannot be read.
async function readEnabled($: EngineInterface): Promise<boolean | undefined> {
  try {
    return (await $.store.get(ENABLED)) !== false
  } catch {
    return undefined
  }
}

export const register: Register = on => {
  // The width of the column the prompt sits in, as the band above it reports;
  // unknown until the band is first laid out.
  let column: number | null = null
  let isEnabled = true


  on('session.start', async ($, e, next) => {
    isEnabled = (await readEnabled($)) ?? isEnabled
    await $.command.register({
      name: 'whip',
      description: 'Turn the whip scene beside the prompt on or off, in every session',
      argumentHint: 'on | off',
    })
    return next(e)
  })

  // /whip on, /whip off, or /whip alone to flip it.
  on('command.run', { command: 'whip' }, async ($, e) => {
    const arg = e.args.trim().toLowerCase()
    const wasEnabled = (await readEnabled($)) ?? isEnabled
    const next = arg === 'on' || arg === 'bật' ? true : arg === 'off' || arg === 'tắt' ? false : !wasEnabled

    await $.store.set(ENABLED, next)
    isEnabled = next
    $.ui.invalidate('ui.render')

    return {
      text: next
        ? 'Whip scene on, in every session. `/whip off` hides it.'
        : 'Whip scene off, in every session. `/whip on` brings it back.',
    }
  })

  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    column = e.props.bodyColumns + 5
    return next(e)
  })

  on('ui.render', { component: 'BesidePrompt' }, async ($, e, next) => {
    const { isWorking, floatRows, floatColumns } = e.props

    // Another session may have flipped the switch since this one last looked.
    isEnabled = (await readEnabled($)) ?? isEnabled

    // Desktop only: the terminal has no gutters beside its prompt.
    if (!isEnabled || e.surface !== 'desktop' || floatRows < ABOVE || floatColumns < 40) {
      return next(e)
    }

    // A first guess at where the message box sits in the region, for the
    // drawing to use until the surface reports what the region floats over.
    // The cell stands just right of the box; the box is centred in the pane.
    const width = floatColumns - 1
    const box = Math.min(width - 4, column !== null ? column + 8 : Math.round(width * 0.72))
    const gutter = Math.max(0, Math.floor((floatColumns - box) / 2 - 1.4))
    const right = width - gutter - 1.4
    const room = { left: right - box, right, top: ABOVE, bottom: ABOVE + 2.7 }

    const { Box, Client } = $.ui.resolve({ ...e, surface: e.surface })

    return (
      <Box width={0}>
        <Box position="absolute" anchor="above" bottom={-BESIDE} right={-gutter}>
          <Client
            key="whip"
            module="./whip.tsx"
            props={{ working: isWorking, room, columns: width, rows: ABOVE + BESIDE }}
            width={width}
            height={ABOVE + BESIDE}
          />
        </Box>
      </Box>
    )
  })
}
