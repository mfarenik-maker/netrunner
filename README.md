# netrunner

A cyberpunk "netrunner" theme for the Claude desktop app's Code tab. The screen changes color as the conversation's context window fills, so you can see at a glance how much room is left.

## What it does

- **Animated circuit backdrop** with data pulses, a rotating ring and a HUD frame, kept clear in the middle where the text sits.
- **Context colors:** teal below 200k tokens, amber from 200k, red from 380k. Both thresholds can be changed.
- **Message styles:** your messages in teal, Claude's replies in red, each with a soft neon glow around the box, and scanlines.
- **Sounds:** buzzy, glitchy cues as if heard through a staticky interface: a crushed blip when you send, a falling sweep when Claude finishes, an ICE-breach alarm when Claude needs you, and a ship's core powering down when the session compacts. On Windows they play through Windows' own sound player.
- **Control pane:** a context meter, buttons to force a color, threshold steppers, on/off switches for every effect, and sound test buttons. Your settings are saved for new sessions.

## Install

In a Claude Code session:

```
/plugin install netrunner --marketplace mfarenik-maker/netrunner
```

Answer `y` to add the marketplace, then choose a scope. Start a new session to load it.

## Use

- Click **Controls** in the `NET //` row above the message box, or right-click the conversation and choose **Netrunner controls**.
- `/netrun` opens the pane. `/netrun teal`, `/netrun amber` or `/netrun red` forces a color, and `/netrun auto` goes back to automatic.

The theme draws in the desktop and mobile apps. The terminal and editors don't draw themes.

## Files

| Path | What it is |
| --- | --- |
| `hooks/register.tsx` | The mod: theme, context tracking, sounds, pane |
| `hooks/make-colors.js` | Turns a few anchor colors into the app's full palette |
| `types/index.d.ts` | Types for the settings the pane reads |
| `sounds/*.wav` | The sound clips |
| `tools/make-wavs.ps1` | Rebuilds the sound clips (`-OutDir sounds`); reports each file's peak so a silent file is caught |
| `tests/` | Tests, run with `claude plugin test .` |

## Develop

```
claude plugin validate .
claude plugin test .
```

To try changes live, start Claude Code with `--plugin-dir <this folder>`.

## License

MIT. See [LICENSE](LICENSE).
