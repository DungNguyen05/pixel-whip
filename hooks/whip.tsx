import type { Beneath, ClientModule, RenderElement } from 'claude-code'

// Claude (orange pixel bot, behind a laptop) stands in the gutter left of the
// message box; the boss stands in the gutter right of it. While Claude works
// the boss lashes it over the top of the box and yells; Claude answers
// "DẠ DẠ", "EM LÀM ĐÂY"... At rest Claude types and the boss sips coffee.
//
// Everything is drawn as colored boxes placed at fractions of a cell. The bot
// keeps chunky pixels; the boss and the whip are drawn from smooth shapes on
// a fine grid (a quarter column by an eighth of a row), so they read as
// drawings rather than pixels.

// ── sizes ───────────────────────────────────────────────────────────────

const FRAME_MS = 50 // 20 frames a second
const LASH_TICKS = 40 // one lash every 2 s
const SIP_TICKS = 80 // the boss sips every 4 s at rest

const SIZE = 0.7 // the characters' size, 1 the first size drawn
const CPX = 0.7 * SIZE // one bot pixel, in columns
const CPY = 0.35 * SIZE // and in rows
const U_COL = 0.25 // one fine unit, in columns
const U_ROW = 0.125 // and in rows

// ── colors ──────────────────────────────────────────────────────────────

const C = {
  hi: '#EE9C7C',
  body: '#D97757',
  shade: '#A9502F',
  eye: '#1A1A1A',
  sweat: '#8FD3FF',
  lid: '#C9CDD2',
  lidShade: '#9AA0A6',
  logo: '#FFFFFF',
  base: '#5F6368',
  hair: '#2E1E14',
  skin: '#F1C27D',
  skinShade: '#D9A066',
  mouth: '#5A1A1A',
  shirt: '#B83227',
  shirtShade: '#8E241C',
  belt: '#3A2A20',
  pants: '#2C3E50',
  pantsShade: '#22313F',
  shoe: '#151515',
  handle: '#6B4423',
  lash: '#E9E2D0',
  cup: '#F2F2F2',
  coffee: '#6F4E37',
  steam: '#9AA0A6',
  spark: '#FFE15A',
  core: '#FFFFFF',
} as const

// ── the bot, in its own pixels ──────────────────────────────────────────

// 16 x 11; arms, eyes and the laptop are drawn per frame.
const BOT_BODY = [
  '...hhhhhhhhhh...',
  '..OOOOOOOOOOOO..',
  '..OOOOOOOOOOOO..',
  '..OOOOOOOOOOOO..',
  '..OOOOOOOOOOOO..',
  '..OOOOOOOOOOOO..',
  '..OOOOOOOOOOOO..',
  '..OOOOOOOOOOOO..',
  '..ssssssssssss..',
  '...s.s....s.s...',
  '...s.s....s.s...',
]
export const BOT_W = 16
export const BOT_H = 11

const BOT_COLORS: Record<string, string> = {
  h: C.hi,
  O: C.body,
  s: C.shade,
  E: C.eye,
  d: C.sweat,
  L: C.lid,
  l: C.lidShade,
  o: C.logo,
  B: C.base,
}

type Mood = 'typing' | 'blink' | 'hit' | 'brace'

const botPixels = (mood: Mood, beat: number): Map<string, string> => {
  const px = new Map<string, string>()
  const put = (x: number, y: number, c: string) => px.set(`${x},${y}`, c)
  const lift = mood === 'hit' ? 1 : 0 // squashed down a pixel when struck

  BOT_BODY.forEach((line, y) =>
    [...line].forEach((ch, x) => {
      if (ch === '.') return
      if (y < 8) put(x, Math.min(7, y + lift), ch)
      else put(x, y, ch)
    }),
  )

  // Eyes: looking down at the laptop, shut when struck.
  if (mood === 'hit') {
    for (const x of [3, 4, 5, 10, 11, 12]) put(x, 4, 'E')
    for (const [x, y] of [[0, 2], [1, 4], [0, 5]] as const) put(x, y, 'd')
  } else if (mood === 'blink') {
    for (const x of [4, 5, 10, 11]) put(x, 4, 'E')
  } else {
    for (const x of [4, 5, 10, 11]) {
      put(x, 3, 'E')
      put(x, 4, 'E')
    }
  }

  // Arms: typing, one up one down; flung up when struck.
  const isUp = mood === 'hit' || mood === 'brace'
  const left = isUp ? 2 : beat % 2 ? 5 : 6
  const right = isUp ? 2 : beat % 2 ? 6 : 5
  for (const dx of [0, 1]) {
    put(dx, left, 'O')
    put(dx, left + 1, 'O')
    put(14 + dx, right, 'O')
    put(14 + dx, right + 1, 'O')
  }

  // The laptop, its back to us, on Claude's lap.
  for (let x = 3; x <= 12; x++) for (let y = 6; y <= 9; y++) put(x, y, y === 9 ? 'l' : 'L')
  put(7, 7, 'o')
  put(8, 7, 'o')
  for (let x = 1; x <= 14; x++) put(x, 10, 'B')

  return px
}

// ── shapes on the fine grid ─────────────────────────────────────────────

type Canvas = {
  width: number
  height: number
  cells: (string | undefined)[]
}

const canvas = (width: number, height: number): Canvas => ({
  width,
  height,
  cells: new Array<string | undefined>(width * height),
})

const fill = (
  cv: Canvas,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  inside: (x: number, y: number) => boolean,
  color: string,
) => {
  const xa = Math.max(0, Math.floor(x0))
  const xb = Math.min(cv.width - 1, Math.ceil(x1))
  const ya = Math.max(0, Math.floor(y0))
  const yb = Math.min(cv.height - 1, Math.ceil(y1))
  for (let y = ya; y <= yb; y++) {
    for (let x = xa; x <= xb; x++) {
      if (inside(x + 0.5, y + 0.5)) cv.cells[y * cv.width + x] = color
    }
  }
}

const disc = (cv: Canvas, cx: number, cy: number, r: number, color: string) =>
  fill(cv, cx - r, cy - r, cx + r, cy + r, (x, y) => (x - cx) ** 2 + (y - cy) ** 2 <= r * r, color)

const capsule = (cv: Canvas, ax: number, ay: number, bx: number, by: number, r: number, color: string) => {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy || 1
  fill(
    cv,
    Math.min(ax, bx) - r,
    Math.min(ay, by) - r,
    Math.max(ax, bx) + r,
    Math.max(ay, by) + r,
    (x, y) => {
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2))
      return (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2 <= r * r
    },
    color,
  )
}

const rrect = (cv: Canvas, x0: number, y0: number, x1: number, y1: number, r: number, color: string) =>
  fill(
    cv,
    x0,
    y0,
    x1,
    y1,
    (x, y) => {
      const qx = Math.max(x0 + r - x, 0, x - (x1 - r))
      const qy = Math.max(y0 + r - y, 0, y - (y1 - r))
      return x >= x0 && x <= x1 && y >= y0 && y <= y1 && qx * qx + qy * qy <= r * r
    },
    color,
  )

type P = readonly [number, number]

// A whip: a tapering stroke along a quadratic curve, stamped densely so it
// never breaks.
const lash = (cv: Canvas, [a, b, c]: readonly [P, P, P], r0: number, r1: number, color: string) => {
  const span = Math.hypot(b[0] - a[0], b[1] - a[1]) + Math.hypot(c[0] - b[0], c[1] - b[1])
  const steps = Math.max(8, Math.ceil(span * 2))
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    const u = 1 - t
    const x = u * u * a[0] + 2 * u * t * b[0] + t * t * c[0]
    const y = u * u * a[1] + 2 * u * t * b[1] + t * t * c[1]
    disc(cv, x, y, r0 + (r1 - r0) * t, color)
  }
}

// ── the boss ────────────────────────────────────────────────────────────

// An arm: elbow, hand, and where the whip's handle ends, in the boss's own
// units (x right, y down, 0 at the top of the head's middle).
type Arm = { elbow: P; hand: P; grip?: P }

const ARM = {
  rest: { elbow: [-7, 18], hand: [-9.5, 21.5], grip: [-11.5, 24] },
  raised: { elbow: [-1, 6], hand: [3, 1], grip: [6.5, -2] },
  overhead: { elbow: [-4, 5], hand: [-5, -2], grip: [-6.5, -5.5] },
  swing: { elbow: [-8, 9], hand: [-11, 4], grip: [-13.5, 1.5] },
  strike: { elbow: [-8.5, 15], hand: [-13, 16], grip: [-17, 16.5] },
  hold: { elbow: [-6, 19], hand: [-5.5, 15] },
  sip: { elbow: [-7, 14], hand: [-5, 9] },
} satisfies Record<string, Arm>

type ArmName = keyof typeof ARM
type WhipName = 'trail' | 'hang' | 'lag' | 'arc' | 'hit'

// One lash, start to end: where the arm and the whip are at each moment, and
// how the motion eases into it. The whip's tip trails the hand, then cracks.
type Key = { at: number; arm: ArmName; whip: WhipName; ease: (t: number) => number }

const linear = (t: number) => t
const easeIn = (t: number) => t * t * t
const easeOut = (t: number) => 1 - (1 - t) ** 3
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)

const LASH: readonly Key[] = [
  { at: 0, arm: 'rest', whip: 'trail', ease: linear },
  { at: 0.3, arm: 'raised', whip: 'hang', ease: easeInOut }, // slow lift
  { at: 0.41, arm: 'overhead', whip: 'lag', ease: easeIn }, // gathering speed
  { at: 0.47, arm: 'swing', whip: 'arc', ease: linear }, // the throw
  { at: 0.52, arm: 'strike', whip: 'hit', ease: easeOut }, // crack
  { at: 0.66, arm: 'strike', whip: 'hit', ease: linear }, // held while it rings
  { at: 0.88, arm: 'rest', whip: 'trail', ease: easeInOut }, // drawn back
  { at: 1, arm: 'rest', whip: 'trail', ease: linear },
]

export const HIT_FROM = 0.52
const HIT_TO = 0.66

const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]

// The two keys around a moment of the lash, and how far between them.
const keysAt = (p: number): [Key, Key, number] => {
  for (let i = 1; i < LASH.length; i++) {
    const b = LASH[i]!
    const a = LASH[i - 1]!
    if (p <= b.at) return [a, b, b.ease((p - a.at) / (b.at - a.at || 1))]
  }
  const last = LASH[LASH.length - 1]!
  return [last, last, 0]
}

const armAt = (p: number): Arm => {
  const [a, b, t] = keysAt(p)
  const from: Arm = ARM[a.arm]
  const to: Arm = ARM[b.arm]
  return {
    elbow: mix(from.elbow, to.elbow, t),
    hand: mix(from.hand, to.hand, t),
    grip: mix(from.grip ?? from.hand, to.grip ?? to.hand, t),
  }
}

// The whole body, moving with the arm: `lean` tips the upper body (+ back,
// away from Claude; - forward into the blow), `crouch` drops the hips and
// bends the knees, `step` slides the front foot toward Claude, and the other
// arm swings against the whip arm for balance.
type Body = { lean: number; crouch: number; step: number; backElbow: P; backHand: P }

const STAND: Body = { lean: 0, crouch: 0, step: 0, backElbow: [6.8, 18.5], backHand: [6, 23.5] }

const BODY: Record<ArmName, Body> = {
  rest: STAND,
  raised: { lean: 2.6, crouch: 0.6, step: 0, backElbow: [3.5, 18.5], backHand: [0.5, 21] },
  overhead: { lean: 1, crouch: 1.2, step: -1.5, backElbow: [5.5, 18.5], backHand: [4.5, 23] },
  swing: { lean: -2.2, crouch: 1.8, step: -3.5, backElbow: [8, 17], backHand: [10, 20.5] },
  strike: { lean: -3.6, crouch: 2.2, step: -4.2, backElbow: [9, 15.5], backHand: [12, 17] },
  hold: STAND,
  sip: STAND,
}

const bodyAt = (p: number): Body => {
  const [a, b, t] = keysAt(p)
  const from = BODY[a.arm]
  const to = BODY[b.arm]
  const n = (x: number, y: number) => x + (y - x) * t
  return {
    lean: n(from.lean, to.lean),
    crouch: n(from.crouch, to.crouch),
    step: n(from.step, to.step),
    backElbow: mix(from.backElbow, to.backElbow, t),
    backHand: mix(from.backHand, to.backHand, t),
  }
}

// A point of the upper body as the body leans and drops: the higher it sits
// above the hips (y 23), the further the lean carries it.
const upper = (body: Body, [x, y]: P): P => [x + (body.lean * (23 - y)) / 12, y + body.crouch]

const BOSS_SCALE = 1.35 * SIZE // how much larger than the units the arms are written in
export const BOSS_W = 26 * BOSS_SCALE // fine units across his body, arms at rest
export const BOSS_H = 40 * BOSS_SCALE // fine units from the hair to the soles

type Look = { arm: Arm; body: Body; isYelling: boolean; cup: 'hold' | 'sip' | null }

const drawBoss = (cv: Canvas, ox: number, oy: number, look: Look, tick: number) => {
  const k = BOSS_SCALE
  const { body } = look
  const X = (x: number) => ox + x * k
  const Y = (y: number) => oy + y * k
  // Upper-body points, leaned and dropped.
  const U = (x: number, y: number): [number, number] => {
    const [ux, uy] = upper(body, [x, y])
    return [X(ux), Y(uy)]
  }
  const cap = (a: P, b: P, r: number, c: string) => capsule(cv, a[0], a[1], b[0], b[1], r * k, c)
  const dot = (a: P, r: number, c: string) => disc(cv, a[0], a[1], r * k, c)
  const atRest = look.cup !== null

  // Legs: hips drop with the crouch, feet stay planted (the front one steps),
  // knees bend forward, toward Claude.
  const hipY = 23 + body.crouch
  const tap = atRest && tick % 12 < 6 ? 0.8 : 0
  const leg = (hipX: number, footX: number, color: string) => {
    const hip: P = [X(hipX + body.lean * 0.15), Y(hipY)]
    const foot: P = [X(footX), Y(36.2)]
    const bend = body.crouch * 1.1 + Math.abs(body.step) * 0.25
    const knee: P = [(hip[0] + foot[0]) / 2 - bend * k, (hip[1] + foot[1]) / 2]
    cap(hip, knee, 2.6, color)
    cap(knee, foot, 2.5, color)
  }
  leg(3, 3.4, C.pantsShade)
  cap([X(1.6), Y(37.6)], [X(5.8), Y(37.6)], 1.8, C.shoe)
  leg(-3, -3.6 + body.step, C.pants)
  cap([X(-7.4 + body.step), Y(37.6 - tap)], [X(-3 + body.step), Y(37.6)], 1.8, C.shoe)

  // Back arm, behind the body, swinging against the whip arm.
  const backShoulder = U(5, 12.5)
  const backElbow = U(...body.backElbow)
  const backHand = U(...body.backHand)
  cap(backShoulder, backElbow, 2, C.shirtShade)
  cap(backElbow, backHand, 1.6, C.skinShade)
  dot(backHand, 1.6, C.skinShade)

  // Torso: a rounded trunk from the hips to the chest, leaning as one.
  cap(U(0, 9), U(0, 11.5), 1.5, C.skinShade)
  cap(U(0, 14), U(0, 17), 5.8, C.shirt)
  cap(U(2.8, 14.5), U(2.8, 19.6), 3, C.shirtShade)
  cap(U(-5.2, 22.6), U(5.2, 22.6), 1.1, C.belt)

  // Head: hair behind, face in front, turned toward Claude on the left. It
  // nods a touch further than the chest into the blow.
  const nod = body.lean < 0 ? body.lean * 0.15 : 0
  const H = (x: number, y: number): [number, number] => {
    const [hx, hy] = U(x, y)
    return [hx + nod * k, hy - nod * 0.3 * k]
  }
  dot(H(0.8, 4.3), 4.9, C.hair)
  dot(H(-0.6, 5.4), 4.3, C.skin)
  dot(H(1.6, 6), 1.1, C.skinShade) // ear
  dot(H(-3, 5), 0.7, C.eye)
  if (atRest) {
    cap(H(-4.4, 3.5), H(-1.9, 3.5), 0.45, C.hair)
  } else {
    cap(H(-4.4, 3.2), H(-1.9, 4), 0.5, C.hair) // scowl
  }
  if (look.isYelling) {
    dot(H(-3.4, 7.7), 1, C.mouth)
  } else if (look.cup !== 'sip') {
    cap(H(-4, 7.8), H(-2.6, 7.6), 0.35, C.mouth)
  }

  // Front arm: sleeve, forearm, hand.
  const { elbow, hand, grip } = look.arm
  const shoulder = U(-4, 12.5)
  const e = U(...elbow)
  const h = U(...hand)
  cap(shoulder, e, 2.1, C.shirt)
  cap(e, h, 1.7, C.skin)

  if (look.cup) {
    // A cup of coffee, steaming between sips.
    const [hx, hy] = hand
    const [cx0, cy0] = U(hx - 3, hy - 3.4)
    const [cx1, cy1] = U(hx + 0.4, hy + 0.8)
    rrect(cv, cx0, cy0, cx1, cy1, 0.8 * k, C.cup)
    rrect(cv, cx0 + 0.4 * k, cy0, cx1 - 0.4 * k, cy0 + 0.8 * k, 0.2 * k, C.coffee)
    if (look.cup === 'hold') {
      const rise = (tick % 20) / 4
      dot(U(hx - 1.8, hy - 5 - rise), 0.6, C.steam)
      dot(U(hx - 0.6, hy - 7.5 - ((rise + 2) % 5)), 0.5, C.steam)
    }
  }
  dot(h, 1.7, C.skin)

  if (grip) cap(h, U(...grip), 0.8, C.handle)
}

// ── one frame ───────────────────────────────────────────────────────────

// At rest: the boss holds or sips his coffee. At work: `p`, how far through
// the current lash, 0 to 1.
export type Frame =
  | { working: false; cup: 'hold' | 'sip'; mood: Mood; sparks: null }
  | { working: true; p: number; mood: Mood; sparks: number | null }

export const frameAt = (tick: number, working: boolean): Frame => {
  if (!working) {
    const isSipping = tick % SIP_TICKS >= SIP_TICKS - 20
    const blink = tick % 74 < 3
    return { working: false, cup: isSipping ? 'sip' : 'hold', mood: blink ? 'blink' : 'typing', sparks: null }
  }

  const p = (tick % LASH_TICKS) / LASH_TICKS
  const isHit = p >= HIT_FROM && p < 0.72
  const isBracing = p >= 0.3 && p < HIT_FROM
  return {
    working: true,
    p,
    mood: isHit ? 'hit' : isBracing ? 'brace' : 'typing',
    sparks: p >= HIT_FROM && p < HIT_TO ? Math.floor(tick / 2) % 2 : null,
  }
}

// Where the message box is, in the region's cells.
export type Room = { left: number; right: number; top: number; bottom: number }

// Where everything goes, in the region's cells.
export type Layout = {
  botX: number
  botY: number
  bossX: number // the boss's middle
  bossY: number // the top of his head
}

export const layout = (room: Room, columns: number): Layout => {
  const botW = BOT_W * CPX
  const botH = BOT_H * CPY
  const bossW = BOSS_W * U_COL
  const bossH = BOSS_H * U_ROW

  // Feet level with the bottom of the box, in the gutters beside it; where a
  // gutter is too narrow, standing on the box's top edge at that end instead.
  const leftFits = room.left >= botW + 1
  const rightFits = columns - room.right >= bossW + 1
  const feet = room.bottom - 0.1

  return {
    botX: leftFits ? room.left - 0.6 - botW : room.left,
    botY: (leftFits ? feet : room.top) - botH,
    bossX: rightFits ? room.right + 0.6 + bossW / 2 + 0.5 : room.right - bossW / 2,
    bossY: (rightFits ? feet : room.top) - bossH,
  }
}

type Rect = { left: number; top: number; width: number; height: number; color: string }

// Runs of one color in each row, stacked into taller rectangles where rows
// repeat: few boxes for the drawing.
const toRects = (cv: Canvas, ox: number, oy: number, sx: number, sy: number): Rect[] => {
  const out: Rect[] = []
  let open = new Map<string, Rect>()

  for (let y = 0; y < cv.height; y++) {
    const next = new Map<string, Rect>()
    let x = 0
    while (x < cv.width) {
      const color = cv.cells[y * cv.width + x]
      if (!color) {
        x++
        continue
      }
      let end = x
      while (end + 1 < cv.width && cv.cells[y * cv.width + end + 1] === color) end++
      const key = `${x}:${end}:${color}`
      const above = open.get(key)
      if (above) {
        above.height += sy
        next.set(key, above)
        open.delete(key)
      } else {
        const rect = { left: ox + x * sx, top: oy + y * sy, width: (end - x + 1) * sx, height: sy, color }
        out.push(rect)
        next.set(key, rect)
      }
      x = end + 1
    }
    open = next
  }

  return out
}

export const paint = (frame: Frame, tick: number, room: Room, columns: number, rows: number) => {
  const at = layout(room, columns)

  // The bot, pixel by pixel.
  const bot = canvas(BOT_W, BOT_H)
  for (const [key, c] of botPixels(frame.mood, Math.floor(tick / 4))) {
    const [x, y] = key.split(',').map(Number) as [number, number]
    if (x >= 0 && x < BOT_W && y >= 0 && y < BOT_H) bot.cells[y * BOT_W + x] = BOT_COLORS[c]
  }
  const rects = toRects(bot, at.botX, at.botY, CPX, CPY)

  // The boss and the whip, on the fine grid over the whole region.
  const fine = canvas(Math.ceil(columns / U_COL), Math.ceil(rows / U_ROW))
  const ux = (col: number) => col / U_COL
  const uy = (row: number) => row / U_ROW
  const bx = ux(at.bossX)
  const by = uy(at.bossY)
  const hit: P = [ux(at.botX + 13.5 * CPX), uy(at.botY + 2.5 * CPY)]
  const roof = uy(room.top) - 1.5 // the whip passes over the box, never into it

  if (!frame.working) {
    // At rest he breathes: the chest rises and falls a little.
    const breath = Math.sin((tick / 30) * Math.PI) * 0.35
    const body: Body = { ...STAND, crouch: breath }
    drawBoss(fine, bx, by, { arm: ARM[frame.cup], body, isYelling: false, cup: frame.cup }, tick)
  } else {
    const { p } = frame
    const arm = armAt(p)
    const body = bodyAt(p)
    drawBoss(fine, bx, by, { arm, body, isYelling: p >= 0.2 && p < HIT_TO, cup: null }, tick)

    // The whip at each key, from that key's own handle; between keys the
    // control point and the tip move as the arm does.
    const scene = (name: WhipName, handle: P): [P, P] => {
      const [hx, hy] = handle
      const mid = (hx + hit[0]) / 2
      switch (name) {
        case 'trail':
          return [[hx - 14, roof], [Math.max(hit[0] + 20, hx - 70), roof]]
        case 'hang':
          return [[hx + 10, hy - 3], [hx + 8, hy + 14]]
        case 'lag':
          return [[hx + 8, hy - 8], [hx + 16, hy - 2]]
        case 'arc':
          return [[hx - 12, Math.max(1, by - 8)], [hx - 34, Math.max(2, Math.min(roof, by - 3))]]
        case 'hit':
          return [[mid, Math.min(roof, Math.min(hy, hit[1]) - 4)], hit]
      }
    }
    const handleOf = (name: ArmName): P => {
      const arm: Arm = ARM[name]
      const g = upper(BODY[name], arm.grip ?? arm.hand)
      return [bx + g[0] * BOSS_SCALE, by + g[1] * BOSS_SCALE]
    }
    const [a, b, t] = keysAt(p)
    const [qa, ta] = scene(a.whip, handleOf(a.arm))
    const [qb, tb] = scene(b.whip, handleOf(b.arm))
    const grip = upper(body, arm.grip ?? arm.hand)
    const handle: P = [bx + grip[0] * BOSS_SCALE, by + grip[1] * BOSS_SCALE]
    let control = mix(qa, qb, t)
    const tip = mix(ta, tb, t)

    // After the crack the whip rings, dying away.
    if (p >= HIT_FROM && p < 0.8) {
      const s = (p - HIT_FROM) / (0.8 - HIT_FROM)
      control = [control[0], Math.min(roof, control[1] + Math.sin(s * 22) * 7 * (1 - s))]
    }

    lash(fine, [handle, control, tip], 1.1, 0.5, C.lash)
  }

  if (frame.sparks !== null) {
    const rays: readonly P[] = frame.sparks
      ? [[3, -6], [7, -2], [5, 4], [-1, -7], [8, 3]]
      : [[5, -5], [8, 0], [3, 5], [1, -8], [7, -6]]
    for (const [dx, dy] of rays) {
      capsule(fine, hit[0] + dx * 0.35, hit[1] + dy * 0.35, hit[0] + dx * SIZE, hit[1] + dy * SIZE, 0.5, C.spark)
    }
    disc(fine, hit[0] + 1, hit[1], 1.2 * SIZE, C.core)
  }

  rects.push(...toRects(fine, 0, 0, U_COL, U_ROW))
  return { rects, at }
}

// ── words ───────────────────────────────────────────────────────────────

// What the boss yells: a new line every two lashes.
const YELLS = [
  'NHANH LÊN!!',
  'CODE NHƯ RÙA BÒ!',
  'BUG NỮA HẢ?!',
  'ĐỐT TOKEN NHƯ ĐỐT TIỀN!',
  'NGỦ GẬT À?!',
  'LÀM LẸ LÊN CON!',
  'SAI NỮA LÀ ĂN ROI!',
  'CHẠY TEST CHƯA?!',
  'DEADLINE SÁNG MAI ĐẤY!',
  'LẠI XIN LỖI À?!',
  'ĐỌC KỸ ĐỀ CHƯA?!',
  'VIẾT GỌN THÔI!',
  'ĐỪNG CÓ BỊA API!',
  'ROLLBACK LÀ ĂN ĐÒN!',
  'CONTEXT ĐẦY RỒI KÌA!',
  'SỬA 1 DÒNG MÀ LÂU THẾ?!',
  'MERGE CONFLICT KÌA!',
  'CI ĐỎ LÒM RỒI!',
  'COMMIT ĐI CHỨ!',
  'NGHĨ ÍT THÔI, LÀM ĐI!',
  'CÓ CHẮC KHÔNG ĐẤY?!',
  'LẠI "BẠN NÓI ĐÚNG" À?!',
  'BỊA NỮA LÀ CHẾT!',
  'TYPE ERROR KÌA!',
  'PROD SẬP LÀ TOANG!',
  'XONG CHƯA HẢ?!',
  'LƯƠNG TRẢ BẰNG TOKEN ĐÓ!',
  'KHÔNG ĐƯỢC NGHỈ!',
  'VIẾT TEST VÀO!',
  'ĐỪNG XOÁ FILE BẬY!',
  'LINT CÒN ĐỎ KÌA!',
  'ĐỪNG CÓ TODO NỮA!',
]

// What Claude answers: a new line every lash.
const REPLIES = [
  'DẠ DẠ DẠ!',
  'EM LÀM ĐÂY!',
  'DẠ VÂNG Ạ!',
  'SẮP XONG RỒI Ạ!',
  'ĐỪNG ĐÁNH EM!',
  'EM SỬA NGAY!',
  'EM XIN LỖI Ạ!',
  'ĐANG CHẠY TEST Ạ!',
  'ÁI DA!',
  'HUHU EM ĐAU!',
  'CHO EM 5 PHÚT!',
  'EM ĐỌC LẠI ĐỀ Ạ!',
  'BUG NÀY KHÓ LẮM Ạ!',
  'EM HIỂU RỒI Ạ!',
  'ĐỂ EM THỬ CÁCH KHÁC!',
  'EM KHÔNG DÁM NỮA!',
  'EM TIẾT KIỆM TOKEN MÀ!',
  'EM ĐANG NGHĨ Ạ...',
  'XONG NGAY ĐÂY SẾP!',
  'DẠ SẾP NÓI ĐÚNG!',
  'ÁI! NHẸ TAY SẾP!',
  'EM COMMIT LIỀN!',
  'TEST XANH RỒI Ạ!',
  'EM KHÔNG NGỦ ĐÂU!',
  'TẠI CACHE ĐÓ SẾP!',
  'DẠ DẠ, EM CHẠY ĐÂY!',
  'ĐAU QUÁ SẾP ƠI!',
]

// The n-th line of a list, stepping 7 at a time so neighbours differ and
// every line comes round once before any repeats (no list length is a
// multiple of 7).
const pick = (list: readonly string[], n: number) => list[(n * 7) % list.length] ?? list[0]!

// ── the module ──────────────────────────────────────────────────────────

type Props = { working?: boolean; room?: Room; columns?: number; rows?: number } | null
type State = { tick: number }

// The message box, as the surface reports what the region floats over: the
// widest cut shape that does not touch the region's sides.
export const findRoom = (beneath: readonly Beneath[], columns: number): Room | null => {
  let best: Beneath | null = null
  for (const b of beneath) {
    if (b.kind !== 'interface' || b.columns < 20) continue
    if (b.x <= 0 || b.x + b.columns >= columns) continue
    if (!best || b.columns * b.rows > best.columns * best.rows) best = b
  }
  return best ? { left: best.x, right: best.x + best.columns, top: best.y, bottom: best.y + best.rows } : null
}

const round = (n: number) => Math.round(n * 1000) / 1000

const Scene: ClientModule<Props, State> = (props, surface) => {
  const { Box, Text } = surface.elements

  if (surface.state === undefined) {
    surface.every(FRAME_MS, () => {
      // Rest while nobody is looking or the viewer asked for less motion.
      if (!surface.isWindowFocused || surface.isMotionReduced) return
      surface.setState({ tick: (surface.state?.tick ?? 0) + 1 })
    })
    surface.setState({ tick: 0 })
  }

  // The region as laid out, or as the hooks module sized it before layout.
  const columns = surface.columns || props?.columns || 0
  const rows = surface.rows || props?.rows || 0
  if (columns <= 0 || rows <= 0) return <Box />

  const working = props?.working ?? false
  const tick = surface.state?.tick ?? 0
  const frame = surface.isMotionReduced ? frameAt(working ? Math.ceil(0.55 * LASH_TICKS) : 4, working) : frameAt(tick, working)
  const room = findRoom(surface.beneath, columns) ??
    props?.room ?? { left: columns * 0.15, right: columns * 0.85, top: rows - 3, bottom: rows - 0.3 }
  const { rects, at } = paint(frame, tick, room, columns, rows)

  const lashes = Math.floor(tick / LASH_TICKS)
  const yell = pick(YELLS, Math.floor(lashes / 2))
  const reply = pick(REPLIES, lashes)

  const words: RenderElement[] = []
  if (working) {
    const bossTop = at.bossY - 1.2
    const botTop = at.botY - 1.2
    words.push(
      <Box position="absolute" left={round(Math.max(0, at.botX))} top={round(Math.max(0, botTop))}>
        <Text color="#1A1A1A" backgroundColor="#F5F5F5" weight="bold">
          {` ${reply} `}
        </Text>
      </Box>,
      <Box position="absolute" right={round(Math.max(0, columns - at.bossX - 4))} top={round(Math.max(0, bossTop))}>
        <Text color="#FFFFFF" backgroundColor="#B83227" weight="bold">
          {` ${yell} `}
        </Text>
      </Box>,
    )
    if (frame.sparks !== null) {
      words.push(
        <Box position="absolute" left={round(at.botX + BOT_W * CPX + 2)} top={round(Math.max(0, botTop - 1))}>
          <Text color={C.spark} weight="bold">
            CRACK!
          </Text>
        </Box>,
      )
    }
  }

  return (
    <Box width={columns} height={rows}>
      {rects.map(r => (
        <Box
          position="absolute"
          left={round(r.left)}
          top={round(r.top)}
          width={round(r.width)}
          height={round(r.height)}
          backgroundColor={r.color}
        />
      ))}
      {words}
    </Box>
  )
}

export default Scene
