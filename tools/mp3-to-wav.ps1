param([Parameter(Mandatory = $true)][string]$In, [Parameter(Mandatory = $true)][string]$Out)
# Converts an audio file (MP3, M4A, ...) to 16-bit PCM WAV with Windows' own
# Media Foundation transcoder, so Windows' simple sound player (which plays
# only WAV, but starts instantly) can play it. No extra software needed.
# Windows PowerShell 5.1 only (it loads WinRT types).
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
$null = [Windows.Media.Transcoding.MediaTranscoder, Windows.Media.Transcoding, ContentType = WindowsRuntime]
$null = [Windows.Media.MediaProperties.MediaEncodingProfile, Windows.Media.MediaProperties, ContentType = WindowsRuntime]

$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
} | Select-Object -First 1
$asTaskAction = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
  $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncActionWithProgress`1'
} | Select-Object -First 1
function Wait-Op($op, [type]$result) { $t = $asTask.MakeGenericMethod($result).Invoke($null, @($op)); $t.Wait(); $t.Result }

$inPath = (Resolve-Path $In).Path
$outFull = [IO.Path]::GetFullPath($Out)
$outDir = Split-Path $outFull; $outName = Split-Path $outFull -Leaf
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$src = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($inPath)) ([Windows.Storage.StorageFile])
$folder = Wait-Op ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync($outDir)) ([Windows.Storage.StorageFolder])
$dst = Wait-Op ($folder.CreateFileAsync($outName, [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])

$profile = [Windows.Media.MediaProperties.MediaEncodingProfile]::CreateWav([Windows.Media.MediaProperties.AudioEncodingQuality]::High)
$transcoder = New-Object Windows.Media.Transcoding.MediaTranscoder
$prep = Wait-Op ($transcoder.PrepareFileTranscodeAsync($src, $dst, $profile)) ([Windows.Media.Transcoding.PrepareTranscodeResult])
if (-not $prep.CanTranscode) { throw "Cannot convert ${In}: $($prep.FailureReason)" }
$asTaskAction.MakeGenericMethod([double]).Invoke($null, @($prep.TranscodeAsync())).Wait()
"{0} -> {1} ({2:N0} bytes)" -f (Split-Path $inPath -Leaf), $outName, (Get-Item $outFull).Length
