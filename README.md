# netrunner

A cyberpunk "netrunner" theme for the Claude desktop app's Code tab. The screen changes color as the conversation's context window fills, so you can see at a glance how much room is left.

## What it does

- **Animated circuit backdrop** with data pulses, a rotating ring and a HUD frame, kept clear in the middle where the text sits.
- **Context colors:** teal below 200k tokens, amber from 200k, red from 380k. Both thresholds can be changed.
- **Message styles:** your messages in teal, Claude's replies in red, each with a soft neon glow around the box, and scanlines.
- **Sounds:** a short interface click when you send and when Claude finishes, a confirm alert when Claude needs you, and a designed hit when the session compacts. On Windows they play through Windows' own sound player. Sounds by RescopicSound (CC BY-NC 4.0); see [Credits](#credits).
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
| `sounds/*.wav` | The sound clips (CC BY-NC 4.0, see `sounds/CREDITS.md`) |
| `tools/mp3-to-wav.ps1` | Converts an MP3 to WAV with Windows' built-in converter, to swap in other sounds |
| `tools/make-wavs.ps1` | Generates original synthesized clips instead (`-OutDir <folder>`); reports each file's peak |
| `tests/` | Tests, run with `claude plugin test .` |

## Develop

```
claude plugin validate .
claude plugin test .
```

To try changes live, start Claude Code with `--plugin-dir <this folder>`.

## Credits

Sound effects by **RescopicSound**, from Freesound, used under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). Converted from MP3 to WAV; not otherwise edited.

- UI Click - Menu - Modern Interface - Select Small 01 by RescopicSound -- https://freesound.org/s/750435/ -- License: Attribution NonCommercial 4.0 (send)
- UI Click - Menu - Modern Interface - Select Medium by RescopicSound -- https://freesound.org/s/750434/ -- License: Attribution NonCommercial 4.0 (reply)
- UI Alert - Menu - Modern Interface - Confirm Small by RescopicSound -- https://freesound.org/s/750428/ -- License: Attribution NonCommercial 4.0 (alert)
- UI Designed Hit - Modern Interface - Impact Sweetener 02 by RescopicSound -- https://freesound.org/s/750438/ -- License: Attribution NonCommercial 4.0 (compaction)

## License

The code is MIT; see [LICENSE](LICENSE). The sound files in `sounds/` are not: they are CC BY-NC 4.0 by their author (see [sounds/CREDITS.md](sounds/CREDITS.md)), so they can't be used commercially. Replace them for commercial use.
