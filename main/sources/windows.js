// Windows: reads the system "now playing" panel, which Spotify and every browser report to.
import { spawn } from 'node:child_process';

const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' })[0]
function Await($op, $type) { $t = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $null = $t.Wait(5000); $t.Result }
$manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
$reader = New-Object System.IO.StreamReader([Console]::OpenStandardInput())
$pending = $reader.ReadLineAsync()
$want = 'spotify'
$lastKey = ''; $lastArt = $null
while ($true) {
  $picked = $null
  try {
    foreach ($s in $manager.GetSessions()) {
      $app = $s.SourceAppUserModelId
      $match = if ($want -eq 'spotify') { $app -match 'spotify' } else { $app -match 'chrome|edge|brave|firefox|opera|308046B0AF4A39CB' }
      if ($match) { $isPlaying = [int]$s.GetPlaybackInfo().PlaybackStatus -eq 4; if (-not $picked -or $isPlaying) { $picked = $s }; if ($isPlaying) { break } }
    }
    if ($picked) {
      $p = Await ($picked.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
      $time = $picked.GetTimelineProperties()
      $playing = [int]$picked.GetPlaybackInfo().PlaybackStatus -eq 4
      $pos = $time.Position.TotalSeconds
      if ($playing -and $time.LastUpdatedTime.Year -gt 2000) { $pos += ([DateTimeOffset]::Now - $time.LastUpdatedTime).TotalSeconds }
      $key = $want + '|' + $p.Title + '|' + $p.Artist
      if ($key -ne $lastKey) { $lastKey = $key; $lastArt = $null }
      $art = $null
      if (-not $lastArt -and $p.Thumbnail) {
        try {
          $stream = Await ($p.Thumbnail.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
          $net = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($stream)
          $mem = New-Object System.IO.MemoryStream
          $net.CopyTo($mem); $net.Dispose()
          if ($mem.Length -gt 0) { $lastArt = 'data:' + $stream.ContentType + ';base64,' + [Convert]::ToBase64String($mem.ToArray()) }
        } catch { }
      }
      $o = @{ state = 'ok'; want = $want; title = $p.Title; artist = $p.Artist; album = $p.AlbumTitle; art = $lastArt; duration = $time.EndTime.TotalSeconds; position = $pos; playing = $playing }
    } else { $o = @{ state = 'idle'; want = $want } }
  } catch { $o = @{ state = 'idle'; want = $want } }
  [Console]::Out.WriteLine((ConvertTo-Json $o -Compress)); [Console]::Out.Flush()
  if ($pending.Wait(1000)) {
    $line = $pending.Result
    if ($null -eq $line) { exit }
    $pending = $reader.ReadLineAsync()
    try {
      if ($line -eq 'want spotify') { $want = 'spotify' }
      elseif ($line -eq 'want browser') { $want = 'browser' }
      elseif ($picked -and $line -eq 'toggle') { $null = $picked.TryTogglePlayPauseAsync() }
      elseif ($picked -and $line -eq 'next') { $null = $picked.TrySkipNextAsync() }
      elseif ($picked -and $line -eq 'previous') { $null = $picked.TrySkipPreviousAsync() }
    } catch { }
  }
}`;

export function parseWindowsLine(line) {
  let o;
  try { o = JSON.parse(line); } catch { return null; }
  if (o.state !== 'ok' || !o.title) return { want: o.want, state: 'idle' };
  // Windows doesn't share the page address. Music albums name their album; ordinary videos leave it empty.
  if (o.want === 'browser' && !o.album) return { want: o.want, state: 'idle' };
  return {
    want: o.want, state: 'ok',
    track: {
      id: `win:${o.want}:${o.artist}:${o.title}`, uri: null, title: o.title, artist: o.artist || '', album: o.album || '',
      art: o.art || null, duration: o.duration || 0, position: o.position || 0, playing: !!o.playing,
    },
  };
}

let child = null, latest = { state: 'idle' }, buffer = '';
function ensure() {
  if (child) return;
  child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(SCRIPT, 'utf16le').toString('base64')], { windowsHide: true });
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    buffer += d;
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop();
    for (const l of lines) latest = parseWindowsLine(l) ?? latest;
  });
  child.stdin.on('error', () => {});
  const gone = () => { child = null; buffer = ''; latest = { state: 'idle' }; };
  child.on('error', gone);
  child.on('exit', gone);
}

export const createWindows = (want) => ({
  async read() {
    const fresh = !child;
    ensure();
    if (fresh || latest.want !== want) { child?.stdin.write(`want ${want}\n`); return { state: 'waiting' }; }
    return latest;
  },
  async command(action) { if (['toggle', 'next', 'previous'].includes(action)) child?.stdin.write(`${action}\n`); },
});
export const stopWindows = () => child?.kill();
