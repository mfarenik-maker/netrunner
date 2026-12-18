import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeColors, ThemeSetArgs, ThemeSound, ThemeStyle } from 'claude-code'

import type { NetMeter, NetSettings, NetTier } from '../types'
import { makeColors } from './make-colors.js'

type Tier = NetTier
const TIERS: readonly Tier[] = ['teal', 'amber', 'red']
const PANE = 'netrun-control'

// Your text (teal) and Claude's (red).
const USER_TEAL = '#36f0e0'
const REPLY_RED = '#ff3355'
const REPLY_HEAD = '#ff6b80'

const DEFAULTS: NetSettings = {
  glow: true,
  textColors: true,
  scanlines: true,
  motion: true,
  alertSound: true,
  chatSounds: true,
  compactSound: true,
  directSound: true,
  band: true,
  amberAt: 200_000,
  redAt: 380_000,
  forced: null,
}

// Session values the pane draws from. Change the shape tag when a field changes.
const settingsAtom = atom({ plugin: 'netrunner', key: 'settings' } as const, DEFAULTS, { shape: 'settings-3' })
const meterAtom = atom({ plugin: 'netrunner', key: 'meter' } as const, { tokens: null, tier: 'teal' } as NetMeter, {
  shape: 'meter-1',
})

type Hex = `#${string}`
type Ink = {
  main: Hex // traces, borders, headings
  hot: Hex // the data pulses
  dim: Hex // background traces
  spark: Hex // a second accent on a few pulses
  bg: Hex // page
  s1: Hex
  s2: Hex
  s3: Hex
  panel: Hex // reply boxes
  user: Hex // your boxes
  text: Hex
  text2: Hex
  muted: Hex
}

const INK: Record<Tier, Ink> = {
  teal: {
    main: '#00e5d4', hot: '#9ffcff', dim: '#0c5c63', spark: '#ff3df2',
    bg: '#04090b', s1: '#081114', s2: '#0c171b', s3: '#101e22',
    panel: '#081316', user: '#0b2226',
    text: '#d9fbff', text2: '#a3d8dd', muted: '#74a8ae',
  },
  amber: {
    main: '#ffb000', hot: '#ffe39a', dim: '#6b4706', spark: '#ff5a1f',
    bg: '#0b0804', s1: '#130e07', s2: '#19130a', s3: '#20180d',
    panel: '#140f08', user: '#2a1d08',
    text: '#ffefd2', text2: '#e6c897', muted: '#b9996a',
  },
  red: {
    main: '#ff2a3d', hot: '#ffa3ab', dim: '#6e1019', spark: '#ffd0d4',
    bg: '#0c0506', s1: '#14090a', s2: '#1b0c0e', s3: '#221012',
    panel: '#16090b', user: '#2c0d12',
    text: '#ffe2e2', text2: '#ecadb0', muted: '#c38186',
  },
}

// ── The backdrop: one circuit layout, recolored per tier by its <style> ──
// Built once from a fixed seed, so every tier shares the same board.
function rng(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function buildBoard(): string {
  const r = rng(2077)
  const dim: string[] = []
  const bright: string[] = []
  const nodes: string[] = []
  const chips: string[] = []

  // A vertical trace with 45° jogs, kept inside [lo, hi].
  const trace = (x0: number, lo: number, hi: number): string => {
    let x = x0
    let y = -10
    let d = `M${x} ${y}`
    while (y < 1010) {
      y = Math.min(1010, Math.round(y + 50 + r() * 200))
      d += `V${y}`
      if (y >= 1010) break
      if (r() < 0.55) {
        let dx = (r() < 0.5 ? -1 : 1) * (20 + Math.floor(r() * 3) * 20)
        if (x + dx < lo || x + dx > hi) dx = -dx
        x += dx
        y += Math.abs(dx)
        d += `L${x} ${y}`
        if (r() < 0.35) nodes.push(`<circle cx="${x}" cy="${y}" r="${r() < 0.3 ? 5 : 3}" class="${r() < 0.4 ? 'np' : 'n'}"/>`)
      }
    }
    return d
  }

  // Dense at the edges, empty in the middle where the words sit.
  const band = (lo: number, hi: number, count: number, fromEdge: number) => {
    for (let i = 0; i < count; i++) {
      // Bias toward the outer edge.
      const t = Math.pow(r(), 1.6)
      const x = Math.round(fromEdge === 0 ? lo + t * (hi - lo) : hi - t * (hi - lo))
      const d = trace(x, lo, hi)
      if (r() < 0.28) bright.push(d)
      else dim.push(d)
    }
  }
  band(10, 430, 30, 0)
  band(1170, 1590, 30, 1)

  // Short horizontal buses reaching in from the sides.
  for (const [y, side] of [[310, 0], [470, 0], [640, 1], [220, 1], [790, 0]] as const) {
    const reach = 120 + Math.round(r() * 120)
    const d =
      side === 0
        ? `M0 ${y}H${300 + reach}L${330 + reach} ${y + 30}H${360 + reach}`
        : `M1600 ${y}H${1300 - reach}L${1270 - reach} ${y + 30}H${1240 - reach}`
    bright.push(d)
    nodes.push(`<circle cx="${side === 0 ? 360 + reach : 1240 - reach}" cy="${y + 30}" r="5" class="np"/>`)
  }

  // Chip pads.
  for (let i = 0; i < 14; i++) {
    const left = i % 2 === 0
    const x = left ? 20 + Math.round(r() * 340) : 1200 + Math.round(r() * 340)
    const y = 60 + Math.round(r() * 860)
    const w = 18 + Math.round(r() * 40)
    const h = 10 + Math.round(r() * 26)
    chips.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" class="${r() < 0.5 ? 'c' : 'cf'}"/>`)
  }

  const pulses = bright
    .slice(0, 12)
    .map((d, i) => `<path d="${d}" class="p ${['p1', 'p2', 'p3'][i % 3]}" style="animation-delay:-${(i * 1.7).toFixed(1)}s"/>`)
    .join('')

  // HUD frame, top right.
  const seg = Array.from({ length: 16 }, (_, i) =>
    `<rect x="${1262 + i * 18}" y="132" width="13" height="10" class="${i < 11 ? 's' : 'sd'}"/>`,
  ).join('')
  const lines = [0.9, 0.6, 0.75, 0.4]
    .map((w, i) => `<rect x="1262" y="${72 + i * 14}" width="${Math.round(w * 200)}" height="5" class="tx"/>`)
    .join('')
  const hud =
    `<path d="M1240 70V40H1290M1510 40H1560V70M1560 140V170H1510M1290 170H1240V140" class="hud"/>` +
    lines + seg

  // ICE ring, lower left.
  const ice =
    `<g class="ring"><circle cx="250" cy="850" r="128" class="r2"/>` +
    `<circle cx="250" cy="850" r="104" class="r1"/>` +
    `<circle cx="250" cy="850" r="150" class="r1"/></g>` +
    `<circle cx="250" cy="850" r="22" class="n"/><circle cx="250" cy="850" r="8" class="np"/>`

  return (
    `<rect width="1600" height="1000" class="bg"/>` +
    `<rect width="1600" height="1000" fill="url(#dots)"/>` +
    `<g>${dim.map(d => `<path d="${d}" class="t"/>`).join('')}</g>` +
    `<g filter="url(#glow)">${bright.map(d => `<path d="${d}" class="tb"/>`).join('')}${pulses}</g>` +
    chips.join('') +
    `<g filter="url(#glow)">${nodes.join('')}</g>` +
    ice +
    hud +
    `<rect width="1600" height="1000" fill="url(#vig)"/>` +
    `<rect width="1600" height="140" fill="url(#scan)" class="scan"/>`
  )
}

const DEFS =
  `<defs>` +
  `<filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>` +
  `<pattern id="dots" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" class="gd"/></pattern>` +
  `<radialGradient id="vig" cx="0.5" cy="0.5" r="0.5"><stop offset="0" class="v0"/><stop offset="0.6" class="v1"/><stop offset="1" class="v2"/></radialGradient>` +
  `<linearGradient id="scan" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="g0"/><stop offset="0.5" class="g1"/><stop offset="1" class="g0"/></linearGradient>` +
  `</defs>`

const BOARD = buildBoard()

function styleFor(k: Ink): string {
  return (
    `.bg{fill:${k.bg}}` +
    `.gd{fill:${k.dim};opacity:.45}` +
    `.t{fill:none;stroke:${k.dim};stroke-width:1.4}` +
    `.tb{fill:none;stroke:${k.main};stroke-width:1.8;opacity:.7}` +
    `.p{fill:none;stroke:${k.hot};stroke-width:2.6;stroke-linecap:round;stroke-dasharray:6 138;animation:flow 10s linear infinite}` +
    `.p2{animation-duration:14s}.p3{animation-duration:19s;stroke:${k.spark}}` +
    `@keyframes flow{to{stroke-dashoffset:-1440}}` +
    `.n{fill:${k.bg};stroke:${k.main};stroke-width:1.5}` +
    `.np{fill:${k.main};opacity:.6;animation:beat 6s ease-in-out infinite}` +
    `@keyframes beat{0%,100%{opacity:.35}50%{opacity:.95}}` +
    `.c{fill:none;stroke:${k.dim};stroke-width:1.2}.cf{fill:${k.dim};opacity:.55}` +
    `.ring{transform-box:fill-box;transform-origin:center;animation:spin 140s linear infinite}` +
    `.r1{fill:none;stroke:${k.main};stroke-width:1.2;stroke-dasharray:2 10;opacity:.7}` +
    `.r2{fill:none;stroke:${k.dim};stroke-width:7;stroke-dasharray:40 18}` +
    `@keyframes spin{to{transform:rotate(360deg)}}` +
    `.hud{fill:none;stroke:${k.main};stroke-width:2}.s{fill:${k.main}}.sd{fill:${k.dim}}.tx{fill:${k.main};opacity:.5}` +
    `.v0{stop-color:${k.bg};stop-opacity:.88}.v1{stop-color:${k.bg};stop-opacity:.55}.v2{stop-color:${k.bg};stop-opacity:0}` +
    `.g0{stop-color:${k.main};stop-opacity:0}.g1{stop-color:${k.main};stop-opacity:.07}` +
    `.scan{animation:scan 18s linear infinite}` +
    `@keyframes scan{from{transform:translateY(-140px)}to{transform:translateY(1000px)}}`
  )
}


// Static scanlines: thin dark lines every 4 units over the whole scene.
const SCANLINE_DEFS = `<defs><pattern id="sl" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1.5" class="sl"/></pattern></defs>`
const SCANLINE_LAYER = `<rect width="1600" height="1000" fill="url(#sl)"/>`
const STILL_CSS = `.p,.np,.ring,.scan{animation:none}.scan{display:none}`

// A scene name carries the tier and two flags: m/s (moving/still), l/n (lines/none).
const sceneName = (tier: Tier, s: NetSettings) => `netrun-${tier}-${s.motion ? 'm' : 's'}${s.scanlines ? 'l' : 'n'}`

const SCENE_CACHE = new Map<string, string>()
function sceneSource(name: string): string | undefined {
  const hit = SCENE_CACHE.get(name)
  if (hit !== undefined) return hit
  const m = /^netrun-(teal|amber|red)-([ms])([ln])$/.exec(name)
  if (m === null) return undefined
  const tier = m[1] as Tier
  const moving = m[2] === 'm'
  const lines = m[3] === 'l'
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">` +
    `<style>${styleFor(INK[tier])}.sl{fill:#000000;opacity:.38}${moving ? '' : STILL_CSS}</style>` +
    DEFS +
    (lines ? SCANLINE_DEFS : '') +
    BOARD +
    (lines ? SCANLINE_LAYER : '') +
    `</svg>`
  SCENE_CACHE.set(name, svg)
  return svg
}

// ── Theme sounds (used when Direct sound is off) ─────────────────────────
// Dark and buzzy to match sounds/*.wav: detuned squares and saws through a
// low-pass, with crackle for static. The WAVs carry the glitches and bit-crush,
// which theme cues can't do.
const ASK_CUE = {
  reverb: 0.15,
  layers: [
    {
      wave: 'square',
      notes: [220, 220, 0, 'A4'],
      step: 0.13,
      gain: 0.22,
      attack: 0.003,
      release: 0.15,
      glide: -1,
      tremolo: { hz: 13, depth: 0.6 },
      filter: { type: 'lowpass', hz: 2200 },
    },
    { wave: 'saw', notes: [110, 110], step: 0.13, gain: 0.14, attack: 0.003, release: 0.15, filter: { type: 'lowpass', hz: 1400 } },
    { wave: 'crackle', gain: 0.12, attack: 0.002, release: 0.4 },
  ],
} as const

// You sent a message: a crushed double-blip with a burst of static.
// Gains under ~0.1 were too quiet to hear over normal room sound.
const SEND_CUE = {
  layers: [
    {
      wave: 'square',
      notes: [330, 494],
      step: 0.055,
      gain: 0.22,
      attack: 0.003,
      release: 0.07,
      tremolo: { hz: 9, depth: 0.5 },
      filter: { type: 'lowpass', hz: 2600 },
    },
    { wave: 'white', gain: 0.08, attack: 0.002, release: 0.04, filter: { type: 'bandpass', hz: 2500 } },
  ],
} as const

// Claude finished replying: a falling dark sweep and a low thump.
const DONE_CUE = {
  reverb: 0.2,
  layers: [
    { wave: 'saw', notes: [880], gain: 0.2, attack: 0.003, release: 0.25, glide: -24, filter: { type: 'lowpass', hz: 1900 } },
    { wave: 'sine', notes: [0, 98], step: 0.2, gain: 0.3, attack: 0.004, release: 0.25, glide: -3 },
    { wave: 'crackle', gain: 0.08, attack: 0.002, release: 0.3 },
  ],
} as const

// The session compacted: a ship's core powering down. The WAV is the full
// version (~2.8 s); this is the theme's shorter stand-in.
const COMPACT_CUE = {
  reverb: 0.35,
  layers: [
    { wave: 'square', notes: [70], gain: 0.3, attack: 0.002, release: 0.08, filter: { type: 'lowpass', hz: 600 } },
    { wave: 'saw', notes: [1400], gain: 0.12, attack: 0.01, release: 1.6, glide: -24, filter: { type: 'lowpass', hz: 1200 } },
    { wave: 'saw', notes: [110], gain: 0.3, attack: 0.01, release: 1.8, glide: -24, filter: { type: 'lowpass', hz: 700 } },
    { wave: 'crackle', gain: 0.08, attack: 0.002, release: 1.2 },
  ],
} as const

function soundFor(s: NetSettings): ThemeSound | undefined {
  // With direct sound on, the mod plays send/reply/compact itself: leave them out here so they don't double.
  const chat = s.chatSounds && !s.directSound
  const compact = s.compactSound && !s.directSound
  if (!s.alertSound && !chat && !compact) return undefined
  return {
    cues: {
      ...(s.alertSound ? { ask: ASK_CUE } : {}),
      ...(chat ? { send: SEND_CUE, done: DONE_CUE } : {}),
      ...(compact ? { compact: COMPACT_CUE } : {}),
    },
  }
}

// ── Direct sound: the backup path ────────────────────────────────────────
// The theme's own sounds and $.audio.play are silent in the Windows desktop
// app here, so the mod ships WAV files (sounds/) and, on Windows, plays them
// through Windows' own player in a short-lived PowerShell process.
type ClipName = 'send' | 'done' | 'ask' | 'compact'

const isWindowsPath = (path: string) => /^[A-Za-z]:[\\/]/.test(path)

async function playClip($: EngineInterface, name: ClipName, isTest = false): Promise<void> {
  const root = $.plugin.root
  try {
    if (isWindowsPath(root)) {
      const file = `${root}\\sounds\\${name}.wav`.replace(/\//g, '\\').replace(/'/g, "''")
      const { exitCode, stderr } = await $.process.run(
        [
          'powershell.exe',
          '-NoProfile',
          '-NonInteractive',
          '-WindowStyle',
          'Hidden',
          '-Command',
          `(New-Object System.Media.SoundPlayer '${file}').PlaySync()`,
        ],
        { timeoutMs: 10_000 },
      )
      if (exitCode !== 0) throw new Error(`player exited ${exitCode}: ${stderr.trim().slice(0, 200)}`)
    } else {
      await $.audio.play({ asset: `sounds/${name}.wav` })
    }
    if (isTest) $.ui.toast(`NET // played ${name}`)
  } catch (error) {
    $.ui.log(`netrunner: direct sound failed: ${String(error)}`)
    if (isTest) $.ui.toast(`NET // direct sound failed: ${String(error)}`)
  }
}

// ── Colors per tier (made once) ──────────────────────────────────────────
const COLORS = new Map<Tier, ThemeColors>()
function colorsFor($: EngineInterface, tier: Tier): ThemeColors {
  const hit = COLORS.get(tier)
  if (hit !== undefined) return hit
  const k = INK[tier]
  const { theme, problems } = makeColors({
    label: `Netrunner ${tier}`,
    only: 'dark',
    roles: { accent: k.main, danger: '#ff3b4e', success: '#3cff9e', warning: '#ffb000', pro: '#ff3df2' },
    dark: {
      gray: {
        anchors: {
          'surface-0': k.bg,
          'surface-1': k.s1,
          'surface-2': k.s2,
          'surface-3': k.s3,
          'text-primary': k.text,
          'text-secondary': k.text2,
          'text-muted': k.muted,
        },
      },
    },
  })
  const blocking = problems.find(line => line.startsWith("Desktop won't paint"))
  if (blocking !== undefined) $.ui.log(`netrunner ${tier}: ${blocking}`)
  COLORS.set(tier, theme)
  return theme
}

// ── Message styles ───────────────────────────────────────────────────────
// A tiled fill: one dark line every 3 points, drawn over the box color.
const SCAN_FILL = {
  vector: { viewBox: [4, 3], size: [4, 3], repeat: true, paths: [{ d: 'M0 0H4V1H0Z', color: '#00000059' }] },
} as const

function styleFor2(tier: Tier, s: NetSettings): ThemeStyle {
  const k = INK[tier]
  const userInk = s.textColors ? USER_TEAL : k.text
  const replyInk = s.textColors ? REPLY_RED : k.text
  const userEdge = s.textColors ? USER_TEAL : k.main
  const replyEdge = s.textColors ? REPLY_RED : k.main
  const fill = s.scanlines ? { fill: SCAN_FILL } : {}
  return {
    Text: { fontSize: 14, lineHeight: 22 },
    Heading: { fontFamily: ['mono'], color: s.textColors ? REPLY_HEAD : k.main, letterSpacing: 2, fontWeight: 'bold' },
    UserMessage: {
      fontFamily: ['code'],
      color: userInk,
      backgroundColor: k.user,
      borderColor: s.glow ? userEdge : k.dim,
      borderWidth: 1,
      radius: 2,
      padding: 12,
      shadow: s.glow ? { x: 0, y: 0, blur: 16, color: `${userEdge}66` } : 'none',
      ...fill,
    },
    AssistantMessage: {
      color: replyInk,
      backgroundColor: k.panel,
      borderColor: s.glow ? replyEdge : k.dim,
      borderWidth: 1,
      radius: 2,
      padding: 14,
      shadow: s.glow ? { x: 0, y: 0, blur: 16, color: `${replyEdge}55` } : 'none',
      ...fill,
    },
    ToolUse: {
      color: k.main,
      fontFamily: ['code'],
      backgroundColor: k.panel,
      borderColor: k.dim,
      borderWidth: 1,
      radius: 0,
      paddingX: 8,
    },
  }
}

// ── Applying the look ────────────────────────────────────────────────────
let S: NetSettings = DEFAULTS // module copy of the settings, for hooks that run often
let lastKey: string | undefined
let lastSet = 'not set yet'
let lastTokens: number | undefined

const tierFor = (tokens: number | undefined, s: NetSettings): Tier =>
  s.forced ?? (tokens === undefined ? 'teal' : tokens >= s.redAt ? 'red' : tokens >= s.amberAt ? 'amber' : 'teal')

async function apply($: EngineInterface, tier: Tier): Promise<void> {
  const key = `${tier}|${S.glow}|${S.textColors}|${S.scanlines}|${S.motion}|${S.alertSound}|${S.chatSounds}|${S.compactSound}|${S.directSound}`
  if (key === lastKey) return
  lastKey = key
  const k = INK[tier]
  const base: ThemeSetArgs = {
    colors: colorsFor($, tier),
    backdrop: { scene: sceneName(tier, S), glass: { blur: 14, tint: k.bg, opacity: 0.74 } },
  }
  const sound = soundFor(S)
  try {
    const set = await $.theme.set({ ...base, style: styleFor2(tier, S), ...(sound ? { sound } : {}) })
    lastSet = set.isDrawn ? 'theme drawn' : `not drawn: ${set.reason}`
  } catch (error) {
    // An older build may refuse sound or style: fall back to colors and backdrop.
    $.ui.log(`netrunner: ${String(error)}`)
    try {
      const set = await $.theme.set(base)
      lastSet = `full look refused (${String(error)}); fallback ${set.isDrawn ? 'drawn' : 'not drawn'}`
    } catch (again) {
      lastSet = `refused: ${String(again)}`
      lastKey = undefined
      $.ui.log(`netrunner: ${String(again)}`)
    }
  }
}

// Play the shutdown once per compaction, whichever path notices it first.
let lastCompactSound = 0
function compactSound($: EngineInterface): void {
  if (!S.compactSound || !S.directSound) return
  const now = Date.now()
  if (now - lastCompactSound < 30_000) return
  lastCompactSound = now
  void playClip($, 'compact')
}

async function refresh($: EngineInterface): Promise<void> {
  try {
    const { context } = await $.session.usage()
    // Fallback: another plugin can keep the session.compact hook from running,
    // so a big drop in context (over 100k down to under half) counts as one.
    if (context.tokens !== undefined && lastTokens !== undefined && lastTokens > 100_000 && context.tokens < lastTokens / 2) {
      compactSound($)
    }
    if (context.tokens !== undefined) lastTokens = context.tokens
  } catch (error) {
    $.ui.log(`netrunner: usage unavailable: ${String(error)}`)
  }
  const tier = tierFor(lastTokens, S)
  await update($, meterAtom, () => ({ tokens: lastTokens ?? null, tier }))
  await apply($, tier)
}

// Change settings: session state (redraws the pane), saved file (new sessions), theme.
async function change($: EngineInterface, patch: Partial<NetSettings>): Promise<void> {
  S = { ...S, ...patch }
  if (S.redAt <= S.amberAt) S = { ...S, redAt: S.amberAt + 10_000 }
  await update($, settingsAtom, () => S)
  const { forced: _forced, ...saved } = S
  try {
    await $.store.set('settings', saved)
  } catch (error) {
    $.ui.log(`netrunner: settings not saved: ${String(error)}`)
  }
  await refresh($)
}

async function loadSettings($: EngineInterface): Promise<void> {
  let saved: unknown
  try {
    saved = await $.store.get('settings')
  } catch (error) {
    $.ui.log(`netrunner: settings not read: ${String(error)}`)
  }
  const merged: NetSettings = { ...DEFAULTS }
  if (saved !== null && typeof saved === 'object') {
    const o = saved as Record<string, unknown>
    for (const key of TOGGLE_KEYS) {
      if (typeof o[key] === 'boolean') merged[key] = o[key] as boolean
    }
    if (typeof o.amberAt === 'number') merged.amberAt = o.amberAt
    if (typeof o.redAt === 'number') merged.redAt = o.redAt
  }
  S = merged
  await update($, settingsAtom, () => S)
}

async function runNetrun($: EngineInterface, raw: string): Promise<string> {
  const arg = raw.trim().toLowerCase()
  if (arg === '' || arg === 'panel') return openPane($)
  if (arg === 'auto') await change($, { forced: null })
  else if (arg === 'teal' || arg === 'amber' || arg === 'red') await change($, { forced: arg })
  else return 'Usage: /netrun [panel | teal | amber | red | auto]'
  const used = lastTokens === undefined ? 'not measured yet' : `${Math.round(lastTokens / 1000)}k tokens`
  return `NET // context ${used} // tier ${tierFor(lastTokens, S).toUpperCase()}${S.forced ? ' (forced; /netrun auto to release)' : ''} // ${lastSet}`
}

async function openPane($: EngineInterface): Promise<string> {
  try {
    const { isPlaced } = await $.ui.open({ id: PANE, title: 'Netrunner' })
    if (isPlaced) return 'NET // control panel opened'
    $.ui.toast('NET // the app could not show the control panel here')
    return 'NET // the app could not show the control panel here'
  } catch (error) {
    $.ui.log(`netrunner: pane not opened: ${String(error)}`)
    return `NET // pane not opened: ${String(error)}`
  }
}

type ToggleKey =
  | 'glow'
  | 'textColors'
  | 'scanlines'
  | 'motion'
  | 'alertSound'
  | 'chatSounds'
  | 'compactSound'
  | 'directSound'
  | 'band'
const TOGGLES: readonly { key: ToggleKey; label: string }[] = [
  { key: 'glow', label: 'Neon glow' },
  { key: 'textColors', label: 'Teal / red text' },
  { key: 'scanlines', label: 'Scanlines' },
  { key: 'motion', label: 'Backdrop motion' },
  { key: 'band', label: 'Status row above the message box' },
  { key: 'alertSound', label: 'Alert sound (prompts, questions)' },
  { key: 'chatSounds', label: 'Send / reply sounds' },
  { key: 'compactSound', label: 'Core-shutdown sound on compaction' },
  { key: 'directSound', label: 'Direct sound (backup player)' },
]
const TOGGLE_KEYS: readonly ToggleKey[] = TOGGLES.map(t => t.key)

const k = (n: number) => `${Math.round(n / 1000)}k`

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    lastKey = undefined
    await loadSettings($)
    await refresh($)
    try {
      await $.command.register({
        name: 'netrun',
        description: 'Netrunner theme: open the control panel, or force teal | amber | red, or auto',
      })
    } catch (error) {
      $.ui.log(`netrunner: /netrun not registered: ${String(error)}`)
    }
    $.ui.toast(`NETRUNNER online // ${tierFor(lastTokens, S).toUpperCase()} // ${lastSet}`)
    return next(e)
  })

  // Fallback: a typed "/netrun ..." that the app didn't treat as a command.
  on('prompt.submit', async ($, e, next) => {
    const match = /^\s*\/?netrun(?:\s+(\S+))?\s*$/i.exec(e.text)
    if (e.isMeta) return next(e)
    if (match !== null) return { drop: await runNetrun($, match[1] ?? '') }
    if (S.directSound && S.chatSounds) void playClip($, 'send')
    return next(e)
  })

  // Re-check the context after each tool call (mid-turn) and at the end of each turn.
  on('tool.call', async ($, e, next) => {
    const result = await next(e)
    await refresh($)
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (S.directSound && S.chatSounds) void playClip($, 'done')
    await refresh($)
    return result
  })

  // A row above the message box: context level and a button to the control pane.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const s = await read($, settingsAtom)
    if (!s.band || e.props.hasSurvey) return next(e)
    const meter = await read($, meterAtom)
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="row" gap={1} alignItems="center">
        <Text mono color={INK[meter.tier].main}>
          NET // {meter.tokens === null ? '—' : k(meter.tokens)} // {meter.tier.toUpperCase()}
          {s.forced ? ' (forced)' : ''}
        </Text>
        <Button key="netrun-open" label="Controls" onPress={() => openPane($)} />
      </Box>
    )
  })

  // Right-click anywhere in the conversation: a row that opens the pane.
  on('ui.render', { component: 'ContextMenu' }, ($, e) => {
    const { Button } = $.ui.resolve(e)
    return (
      <Button key="netrun-menu" onPress={() => openPane($)}>
        Netrunner controls
      </Button>
    )
  })

  // Compaction empties the window: back to the first tier until the next response.
  on('session.compact', async ($, e, next) => {
    const result = await next(e)
    compactSound($)
    lastTokens = undefined
    await refresh($)
    return result
  })

  on('command.run', { command: 'netrun' }, async ($, e) => ({ text: await runNetrun($, e.args) }))

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    const name = String(e.props.scene ?? '')
    const source = sceneSource(name)
    if (source === undefined) return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg source={source} alt="Glowing circuit traces with pulses of data" />
  })

  // ── The control pane ──
  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const s = await read($, settingsAtom)
    const meter = await read($, meterAtom)
    const ink = INK[meter.tier]
    const ceiling = s.redAt + 20_000
    const pct = meter.tokens === null ? 0 : Math.min(100, Math.round((meter.tokens / ceiling) * 100))

    const tierButton = (label: string, value: Tier | null) => (
      <Button
        key={`tier-${label}`}
        variant={s.forced === value ? 'primary' : 'secondary'}
        onPress={() => change($, { forced: value })}
      >
        {label}
      </Button>
    )

    const stepper = (label: string, field: 'amberAt' | 'redAt') => (
      <Box key={field} flexDirection="row" justifyContent="space-between" alignItems="center">
        <Text>
          {label} at <Text bold>{k(s[field])}</Text>
        </Text>
        <Box flexDirection="row" gap={1}>
          <Button key={`${field}-down`} onPress={() => change($, { [field]: Math.max(10_000, s[field] - 10_000) })}>
            −10k
          </Button>
          <Button key={`${field}-up`} onPress={() => change($, { [field]: s[field] + 10_000 })}>
            +10k
          </Button>
        </Box>
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1}>
        <Text mono bold color={ink.main}>
          NET // CONTROL
        </Text>

        <Box flexDirection="column" gap={0.5}>
          <Box flexDirection="row" justifyContent="space-between">
            <Text mono>
              CONTEXT {meter.tokens === null ? '—' : k(meter.tokens)} / {k(ceiling)}
            </Text>
            <Text mono bold color={ink.main}>
              {meter.tier.toUpperCase()}
              {s.forced ? ' (forced)' : ''}
            </Text>
          </Box>
          <Box backgroundColor="promptBorder" height={0.3} width="100%">
            <Box backgroundColor={ink.main} height={0.3} width={`${pct}%`} />
          </Box>
        </Box>

        <Box flexDirection="column" gap={0.5}>
          <Text dimColor>Color level</Text>
          <Box flexDirection="row" gap={1} flexWrap="wrap">
            {tierButton('Auto', null)}
            {tierButton('Teal', 'teal')}
            {tierButton('Amber', 'amber')}
            {tierButton('Red', 'red')}
          </Box>
        </Box>

        <Box flexDirection="column" gap={0.5}>
          <Text dimColor>Thresholds</Text>
          {stepper('Amber', 'amberAt')}
          {stepper('Red', 'redAt')}
        </Box>

        <Box flexDirection="column" gap={0.5}>
          <Text dimColor>Effects</Text>
          {TOGGLES.map(t => (
            <Box key={t.key} flexDirection="row" justifyContent="space-between" alignItems="center">
              <Text>{t.label}</Text>
              <Button
                key={`toggle-${t.key}`}
                variant={s[t.key] ? 'primary' : 'secondary'}
                onPress={() => change($, { [t.key]: !s[t.key] })}
              >
                {s[t.key] ? 'ON' : 'OFF'}
              </Button>
            </Box>
          ))}
        </Box>

        <Box flexDirection="column" gap={0.5}>
          <Text dimColor>Test the direct sound player</Text>
          <Box flexDirection="row" gap={1} flexWrap="wrap">
            <Button key="test-send" onPress={() => playClip($, 'send', true)}>
              Send
            </Button>
            <Button key="test-done" onPress={() => playClip($, 'done', true)}>
              Reply
            </Button>
            <Button key="test-ask" onPress={() => playClip($, 'ask', true)}>
              Alert
            </Button>
            <Button key="test-compact" onPress={() => playClip($, 'compact', true)}>
              Shutdown
            </Button>
          </Box>
        </Box>

        <Text dimColor>
          Theme sounds play once the speaker in the session's title bar is on. If you hear the test buttons but not the
          theme sounds, turn on Direct sound. Settings are saved for new sessions.
        </Text>
      </Box>
    )
  })
}
