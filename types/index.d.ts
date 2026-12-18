export type NetTier = 'teal' | 'amber' | 'red'

export type NetSettings = {
  /** Neon glow around message boxes. */
  glow: boolean
  /** Your text teal, Claude's text red. */
  textColors: boolean
  /** Scanlines over the backdrop and message boxes. */
  scanlines: boolean
  /** Backdrop animation. */
  motion: boolean
  /** Alert when a permission prompt or question appears. */
  alertSound: boolean
  /** Short chirps when you send and when Claude replies. */
  chatSounds: boolean
  /** The core-shutdown sound when the session compacts. */
  compactSound: boolean
  /** Play send/reply sounds from the mod itself (backup when theme sounds are silent). */
  directSound: boolean
  /** Show the status row above the message box. */
  band: boolean
  /** Token count where amber starts. */
  amberAt: number
  /** Token count where red starts. */
  redAt: number
  /** A tier picked by hand, or null for automatic. Not saved across sessions. */
  forced: NetTier | null
}

export type NetMeter = {
  tokens: number | null
  tier: NetTier
}

declare module 'claude-code' {
  interface PluginState {
    netrunner: { settings: Shaped<NetSettings>; meter: Shaped<NetMeter> }
  }
}
