param([string]$OutDir, [double]$Lead = 0.2)
# Renders the netrunner cues into 16-bit mono PCM WAV files.
$rate = 22050
function New-Wav([string]$path, [double]$seconds, $tones) {
  $n = [int][math]::Ceiling(($seconds + $Lead) * $rate)
  $mix = New-Object double[] $n
  foreach ($t in $tones) {
    $start = [int][math]::Floor(($t.at + $Lead) * $rate)
    $len = [int][math]::Floor($t.dur * $rate)
    for ($i = 0; $i -lt $len -and ($start + $i) -lt $n; $i++) {
      $time = $i / $rate
      $phase = ($time * $t.hz) % 1
      $tri = 4 * [math]::Abs($phase - 0.5) - 1
      $env = [math]::Min(1, $i / (0.004 * $rate)) * [math]::Exp((-5 * $time) / $t.dur)
      $mix[$start + $i] += $tri * $env * $t.gain
    }
  }
  # Near-silent noise in the lead-in (far below hearing), so the stream isn't pure zeros
  # that some Bluetooth drivers treat as nothing to wake for.
  $rng = New-Object System.Random 7
  $leadN = [int]($Lead * $rate)
  for ($i = 0; $i -lt $leadN; $i++) { $mix[$i] += ($rng.NextDouble() - 0.5) * 0.0002 }
  $ms = New-Object System.IO.MemoryStream
  $w = New-Object System.IO.BinaryWriter($ms)
  $w.Write([Text.Encoding]::ASCII.GetBytes('RIFF')); $w.Write([int](36 + $n * 2))
  $w.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt ')); $w.Write([int]16)
  $w.Write([int16]1); $w.Write([int16]1); $w.Write([int]$rate); $w.Write([int]($rate * 2))
  $w.Write([int16]2); $w.Write([int16]16)
  $w.Write([Text.Encoding]::ASCII.GetBytes('data')); $w.Write([int]($n * 2))
  for ($i = 0; $i -lt $n; $i++) {
    $s = [math]::Max([double]-1.0, [math]::Min([double]1.0, [double]$mix[$i]))  # doubles: int literals pick the Int32 overload and round every sample to 0
    $w.Write([int16][math]::Round($s * 32767))
  }
  $w.Flush()
  [IO.File]::WriteAllBytes($path, $ms.ToArray())
}
function T($hz, $at, $dur, $gain) { [pscustomobject]@{ hz = $hz; at = $at; dur = $dur; gain = $gain } }

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
New-Wav (Join-Path $OutDir 'send.wav') 0.25 @((T 1318.5 0 0.1 0.3), (T 1760 0.045 0.12 0.3), (T 880 0 0.14 0.15))
New-Wav (Join-Path $OutDir 'done.wav') 0.45 @((T 1318.5 0 0.14 0.3), (T 987.8 0.07 0.18 0.3), (T 493.9 0.07 0.3 0.15))
New-Wav (Join-Path $OutDir 'ask.wav') 0.8 @((T 659.3 0 0.08 0.3), (T 987.8 0.07 0.08 0.3), (T 1318.5 0.14 0.08 0.3), (T 1975.5 0.21 0.5 0.25))
# Report each file's peak: a peak of 0 means the file is silent.
foreach ($file in Get-ChildItem $OutDir -Filter *.wav) {
  $b = [IO.File]::ReadAllBytes($file.FullName); $peak = 0
  for ($i = 44; $i -lt $b.Length - 1; $i += 2) { $s = [Math]::Abs([BitConverter]::ToInt16($b, $i)); if ($s -gt $peak) { $peak = $s } }
  if ($peak -lt 1000) { Write-Warning "$($file.Name) is nearly silent (peak $peak)" }
  "{0}: {1} bytes, peak {2} of 32767" -f $file.Name, $b.Length, $peak
}
