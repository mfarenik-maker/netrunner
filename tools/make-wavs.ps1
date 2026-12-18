param([string]$OutDir, [double]$Lead = 0.2, [string[]]$Only = @())
# Renders the netrunner cues into 16-bit mono PCM WAV files: buzzy, glitchy,
# dark, as if heard through a staticky interface. Original sounds, made from
# oscillators and noise. Reports each file's peak so a silent file is caught.
# -Only send,done picks clips; each clip has its own random seed, so building
# one never changes another.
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

# Filtered static: noise through a band (high-pass $hpHz, low-pass sliding
# from $lp0 to $lp1 Hz), chopped into crackle by $density (0..1), with a soft
# attack and a decay. The "computer static" texture.
function Add-Noise($buf, [double]$at, [double]$dur, [double]$gain, [double]$hpHz, [double]$lp0, [double]$lp1, [double]$density = 1.0, [double]$attack = 0.004) {
  $start = [int][math]::Floor(($at + $Lead) * $rate); $len = [int][math]::Floor($dur * $rate)
  $ah = [math]::Exp(-2.0 * [math]::PI * $hpHz / $rate)
  $low = 0.0; $prevX = 0.0; $hp = 0.0; $on = $true
  for ($i = 0; $i -lt $len -and ($start + $i) -lt $buf.Length; $i++) {
    if ($i % 48 -eq 0) { $on = $rng.NextDouble() -lt $density }
    $x = if ($on) { $rng.NextDouble() * 2.0 - 1.0 } else { 0.0 }
    $hp = $ah * ($hp + $x - $prevX); $prevX = $x
    $p = [double]$i / $len
    $lpHz = $lp0 * [math]::Pow($lp1 / $lp0, $p)
    $low += (1.0 - [math]::Exp(-2.0 * [math]::PI * $lpHz / $rate)) * ($hp - $low)
    $env = [math]::Min(1.0, $i / ($attack * $rate)) * [math]::Exp(-3.5 * $p)
    $buf[$start + $i] += $low * $env * $gain
  }
}

function New-Buffer([double]$seconds) { , (New-Object double[] ([int][math]::Ceiling(($seconds + $Lead) * $rate))) }

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
function Wanted([string]$name) { $Only.Count -eq 0 -or $Only -contains $name }

# ── send: a soft hiss of static over a faint electrical buzz (~0.15 s) ──────
if (Wanted 'send') {
  $rng = New-Object System.Random 2077
  $b = New-Buffer 0.18
  Add-Noise $b 0.0 0.15 1.4 900 5200 2600 0.8
  Add-Tone $b 'saw' 120 120 0.0 0.13 0.18 0.8
  Set-Grit $b 1.4 5000 14 1
  Save-Wav $b (Join-Path $OutDir 'send.wav') 0.3
}

# ── done: static that settles down: the hiss darkens and the buzz fades ─────
if (Wanted 'done') {
  $rng = New-Object System.Random 2078
  $b = New-Buffer 0.4
  Add-Noise $b 0.0 0.36 1.3 500 4800 700 0.65 0.01
  Add-Tone $b 'saw' 100 90 0.0 0.34 0.2 0.6
  Set-Grit $b 1.4 4200 14 1
  Save-Wav $b (Join-Path $OutDir 'done.wav') 0.3
}

# ── ask: a hull-breach klaxon: three rising whoops over a low rumble ────────
if (Wanted 'ask') {
  $rng = New-Object System.Random 2079
  $b = New-Buffer 1.55
  foreach ($t in 0.0, 0.5, 1.0) {
    Add-Tone $b 'saw' 330 820 $t 0.42 0.55 4                # the whoop
    Add-Tone $b 'square' 165 410 $t 0.42 0.3 2.5            # an octave below, for weight
  }
  Add-Noise $b 0.0 1.5 0.9 30 260 160 1.0 0.05             # pressure rumble
  Add-Noise $b 0.0 1.5 0.25 1500 4000 3000 0.3             # crackle on the line
  Set-Grit $b 3.0 2800 10 1
  Save-Wav $b (Join-Path $OutDir 'ask.wav') 0.6
}

# ── compact: a large ship's core shutting down (~2.8 s) ───────────────────
# Relay clunk, then the turbine whine and the core's drone both spin down,
# power sputters (stutters and crackle), and a last heavy thump into silence.
if (Wanted 'compact') {
$rng = New-Object System.Random 2080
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
}

# Report each file's peak: a peak near 0 means the file is silent.
foreach ($file in Get-ChildItem $OutDir -Filter *.wav) {
  $bytes = [IO.File]::ReadAllBytes($file.FullName); $peak = 0
  for ($i = 44; $i -lt $bytes.Length - 1; $i += 2) { $s = [Math]::Abs([int][BitConverter]::ToInt16($bytes, $i)); if ($s -gt $peak) { $peak = $s } }
  if ($peak -lt 1000) { Write-Warning "$($file.Name) is nearly silent (peak $peak)" }
  "{0}: {1} bytes, peak {2} of 32767" -f $file.Name, $bytes.Length, $peak
}
