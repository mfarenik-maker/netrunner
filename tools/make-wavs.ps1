param([string]$OutDir, [double]$Lead = 0.2)
# Renders the netrunner cues into 16-bit mono PCM WAV files: buzzy, glitchy,
# dark, as if heard through a staticky interface. Original sounds, made from
# oscillators and noise. Reports each file's peak so a silent file is caught.
$rate = 22050
$rng = New-Object System.Random 2077

# ── Building blocks: each writes into a [double[]] buffer ──────────────────

# A tone that slides from $f0 to $f1 Hz. Waves: square, saw, tri, sine.
# $detune adds a second voice that many Hz higher, which beats against the first: the buzz.
function Add-Tone($buf, [string]$wave, [double]$f0, [double]$f1, [double]$at, [double]$dur, [double]$gain, [double]$detune = 0) {
  $start = [int][math]::Floor(($at + $Lead) * $rate); $len = [int][math]::Floor($dur * $rate)
  $voices = if ($detune -ne 0) { @(0.0, $detune) } else { @(0.0) }
  foreach ($dv in $voices) {
    $phase = 0.0
    for ($i = 0; $i -lt $len -and ($start + $i) -lt $buf.Length; $i++) {
      $p = [double]$i / $len
      $f = $f0 * [math]::Pow($f1 / $f0, $p) + $dv
      $phase = ($phase + $f / $rate) % 1.0
      $v = switch ($wave) {
        'square' { if ($phase -lt 0.5) { 1.0 } else { -1.0 } }
        'saw'    { 2.0 * $phase - 1.0 }
        'tri'    { 4.0 * [math]::Abs($phase - 0.5) - 1.0 }
        default  { [math]::Sin(2 * [math]::PI * $phase) }
      }
      $env = [math]::Min(1.0, $i / (0.003 * $rate)) * [math]::Exp(-4.0 * $p)
      $buf[$start + $i] += $v * $env * $gain / $voices.Count
    }
  }
}

# Static: white noise, optionally chopped into random crackles (density 0..1).
function Add-Static($buf, [double]$at, [double]$dur, [double]$gain, [double]$density = 1.0) {
  $start = [int][math]::Floor(($at + $Lead) * $rate); $len = [int][math]::Floor($dur * $rate)
  $on = $true
  for ($i = 0; $i -lt $len -and ($start + $i) -lt $buf.Length; $i++) {
    if ($i % 64 -eq 0) { $on = $rng.NextDouble() -lt $density }
    if (-not $on) { continue }
    $env = [math]::Exp(-3.0 * $i / $len)
    $buf[$start + $i] += ($rng.NextDouble() * 2.0 - 1.0) * $env * $gain
  }
}

# Glitch: repeats a short slice $times times right after itself (a stutter).
function Add-Stutter($buf, [double]$at, [double]$slice, [int]$times) {
  $s = [int](($at + $Lead) * $rate); $n = [int]($slice * $rate)
  for ($k = 1; $k -le $times; $k++) {
    for ($i = 0; $i -lt $n; $i++) {
      $dst = $s + $k * $n + $i
      if ($dst -lt $buf.Length -and ($s + $i) -lt $buf.Length) { $buf[$dst] = $buf[$s + $i] * (1.0 - 0.15 * $k) }
    }
  }
}

# Grit applied to the whole clip: drive (saturation), a dark low-pass, then
# bit-crush (fewer levels) and sample-hold (a lower sample rate).
function Set-Grit($buf, [double]$drive, [double]$cutoffHz, [int]$bits, [int]$hold) {
  $a = 1.0 - [math]::Exp(-2.0 * [math]::PI * $cutoffHz / $rate)
  $y = 0.0; $held = 0.0
  $levels = [math]::Pow(2, $bits - 1)
  $leadN = [int]($Lead * $rate)
  for ($i = $leadN; $i -lt $buf.Length; $i++) {
    $x = [math]::Tanh($buf[$i] * $drive) / [math]::Tanh($drive)
    $y += $a * ($x - $y)
    if ((($i - $leadN) % $hold) -eq 0) { $held = [math]::Round($y * $levels) / $levels }
    $buf[$i] = $held
  }
}

function Save-Wav($buf, [string]$path, [double]$volume) {
  # Near-silent noise in the lead-in so Bluetooth outputs wake before the sound.
  $leadN = [int]($Lead * $rate)
  for ($i = 0; $i -lt $leadN; $i++) { $buf[$i] += ($rng.NextDouble() - 0.5) * 0.0002 }
  $n = $buf.Length
  $ms = New-Object System.IO.MemoryStream
  $w = New-Object System.IO.BinaryWriter($ms)
  $w.Write([Text.Encoding]::ASCII.GetBytes('RIFF')); $w.Write([int](36 + $n * 2))
  $w.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt ')); $w.Write([int]16)
  $w.Write([int16]1); $w.Write([int16]1); $w.Write([int]$rate); $w.Write([int]($rate * 2))
  $w.Write([int16]2); $w.Write([int16]16)
  $w.Write([Text.Encoding]::ASCII.GetBytes('data')); $w.Write([int]($n * 2))
  for ($i = 0; $i -lt $n; $i++) {
    # Doubles on purpose: [math]::Max(-1, x) with int literals picks Max(int,int)
    # and rounds every sample to 0, which made silent files once.
    $s = [math]::Max([double]-1.0, [math]::Min([double]1.0, [double]$buf[$i] * $volume))
    $w.Write([int16][math]::Round($s * 32767))
  }
  $w.Flush()
  [IO.File]::WriteAllBytes($path, $ms.ToArray())
}

function New-Buffer([double]$seconds) { , (New-Object double[] ([int][math]::Ceiling(($seconds + $Lead) * $rate))) }

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

# ── send: a short crushed double-blip with a burst of static ───────────────
$b = New-Buffer 0.22
Add-Static $b 0 0.03 0.5
Add-Tone $b 'square' 330 370 0.0 0.06 0.55 7
Add-Tone $b 'square' 494 523 0.055 0.08 0.55 9
Add-Stutter $b 0.055 0.012 2
Add-Static $b 0.06 0.12 0.12 0.35
Set-Grit $b 2.5 2600 6 3
Save-Wav $b (Join-Path $OutDir 'send.wav') 0.55

# ── done: "connection established": a falling dark sweep, static, low thump ─
$b = New-Buffer 0.5
Add-Tone $b 'saw' 880 196 0.0 0.26 0.5 5
Add-Static $b 0.0 0.3 0.18 0.5
Add-Tone $b 'square' 147 147 0.2 0.06 0.4 3
Add-Tone $b 'sine' 98 82 0.2 0.25 0.6
Add-Stutter $b 0.09 0.015 2
Set-Grit $b 3.0 1900 6 3
Save-Wav $b (Join-Path $OutDir 'done.wav') 0.6

# ── ask: an ICE-breach alarm: two buzzy pulses, crackle, a glitch between ──
$b = New-Buffer 0.75
foreach ($t in 0.0, 0.26) {
  Add-Tone $b 'square' 220 208 $t 0.17 0.6 13
  Add-Tone $b 'saw' 110 104 $t 0.17 0.35 2
  Add-Static $b $t 0.17 0.2 0.6
}
Add-Stutter $b 0.12 0.018 3
Add-Tone $b 'square' 440 220 0.52 0.16 0.35 11
Set-Grit $b 4.0 2200 5 4
Save-Wav $b (Join-Path $OutDir 'ask.wav') 0.6

# ── compact: a large ship's core shutting down (~2.8 s) ───────────────────
# Relay clunk, then the turbine whine and the core's drone both spin down,
# power sputters (stutters and crackle), and a last heavy thump into silence.
$b = New-Buffer 2.9
Add-Tone $b 'square' 70 55 0.0 0.09 0.7 1                 # relay clunk
Add-Static $b 0.0 0.06 0.45
Add-Tone $b 'saw' 1400 90 0.04 2.3 0.22 3                 # turbine whine winding down
Add-Tone $b 'saw' 110 28 0.04 2.6 0.55 0.7                # core drone, slow beating
Add-Tone $b 'square' 55 22 0.04 2.6 0.35 0.4              # sub layer
Add-Static $b 0.3 1.6 0.14 0.25                           # electrical crackle
Add-Stutter $b 0.75 0.03 2                                # power sputter
Add-Stutter $b 1.35 0.045 3
Add-Tone $b 'sine' 62 30 2.35 0.5 0.9                     # final thump
Add-Static $b 2.35 0.12 0.25
Set-Grit $b 3.5 900 7 2
Save-Wav $b (Join-Path $OutDir 'compact.wav') 0.75

# Report each file's peak: a peak near 0 means the file is silent.
foreach ($file in Get-ChildItem $OutDir -Filter *.wav) {
  $bytes = [IO.File]::ReadAllBytes($file.FullName); $peak = 0
  for ($i = 44; $i -lt $bytes.Length - 1; $i += 2) { $s = [Math]::Abs([int][BitConverter]::ToInt16($bytes, $i)); if ($s -gt $peak) { $peak = $s } }
  if ($peak -lt 1000) { Write-Warning "$($file.Name) is nearly silent (peak $peak)" }
  "{0}: {1} bytes, peak {2} of 32767" -f $file.Name, $bytes.Length, $peak
}
