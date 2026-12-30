// Puts a window behind the desktop icons (Windows) and a still picture on the lock screen (both systems).
import { execFile } from 'node:child_process';
import { access, copyFile, readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { osascript } from './sources/osascript.js';

const mac = process.platform === 'darwin';
const powershell = (script, env = {}) => new Promise((ok, fail) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], { windowsHide: true, timeout: 20000, env: { ...process.env, ...env } }, (e, out) => (e ? fail(e) : ok(out.trim()))));

/* Windows draws its wallpaper in a hidden window. Asking the desktop for it, then moving ours inside, puts us under the icons. */
const BEHIND = String.raw`
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Desk {
  public delegate bool Each(IntPtr h, IntPtr p);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowW(string c, string t);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindowExW(IntPtr p, IntPtr a, string c, string t);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll")] public static extern bool EnumWindows(Each e, IntPtr p);
  [DllImport("user32.dll")] public static extern IntPtr SetParent(IntPtr c, IntPtr p);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int hh, uint f);
  public static string Put(IntPtr me) {
    IntPtr progman = FindWindowW("Progman", null), r, home = IntPtr.Zero;
    SendMessageTimeoutW(progman, 0x052C, new IntPtr(0xD), new IntPtr(1), 0, 1000, out r);
    EnumWindows((h, p) => { if (FindWindowExW(h, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) { IntPtr w = FindWindowExW(IntPtr.Zero, h, "WorkerW", null); if (w != IntPtr.Zero) home = w; } return true; }, IntPtr.Zero);
    IntPtr icons = FindWindowExW(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
    if (home == IntPtr.Zero) home = FindWindowExW(progman, IntPtr.Zero, "WorkerW", null);
    if (home == IntPtr.Zero && icons != IntPtr.Zero) home = progman;
    if (home == IntPtr.Zero) return "none";
    SetParent(me, home);
    SetWindowPos(me, home == progman ? icons : IntPtr.Zero, 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
    return "ok";
  }
}
"@
[Desk]::Put([IntPtr][int64]$env:MOONSLEEVE_WINDOW)`;
export const placeBehindIcons = async (handle) => (await powershell(BEHIND, { MOONSLEEVE_WINDOW: String(handle.length === 8 ? handle.readBigInt64LE() : handle.readInt32LE()) })) === 'ok';

const STORE = path.join(homedir(), 'Library/Application Support/com.apple.wallpaper/Store/Index.plist');
const READ_MAC = `use framework "AppKit"
return (current application's NSWorkspace's sharedWorkspace()'s desktopImageURLForScreen:(current application's NSScreen's mainScreen()))'s |path|() as text`;
const SET_MAC = `use framework "AppKit"
use scripting additions
on run argv
  set u to current application's NSURL's fileURLWithPath:(item 1 of argv)
  repeat with s in current application's NSScreen's screens()
    current application's NSWorkspace's sharedWorkspace()'s setDesktopImageURL:u forScreen:s options:(missing value) |error|:(missing value)
  end repeat
end run`;
const LOCK_WIN = String.raw`
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.System.UserProfile.LockScreen, Windows.System.UserProfile, ContentType = WindowsRuntime]
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
if ($env:MOONSLEEVE_READ) { [Windows.System.UserProfile.LockScreen]::OriginalImageFile.LocalPath; exit }
$m = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$op = ($m | Where-Object { $_.IsGenericMethod -and $_.GetParameters()[0].ParameterType.Name -like 'IAsyncOperation*1' })[0]
$act = ($m | Where-Object { -not $_.IsGenericMethod })[0]
$t = $op.MakeGenericMethod([Windows.Storage.StorageFile]).Invoke($null, @([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:MOONSLEEVE_IMAGE))); $t.Wait()
$act.Invoke($null, @([Windows.System.UserProfile.LockScreen]::SetImageFileAsync($t.Result))).Wait()`;

/** folder: where Moonsleeve keeps its pictures. The picture that was there before is remembered and put back. */
export function createLockPicture(folder) {
  const note = path.join(folder, 'picture-before.json'), backup = path.join(folder, 'wallpaper-before.plist');
  let count = 0, busy = Promise.resolve();
  const exists = (f) => access(f).then(() => true, () => false);
  const setImage = (file) => (mac ? osascript(SET_MAC, [file]) : powershell(LOCK_WIN, { MOONSLEEVE_IMAGE: file }));
  const queue = (job) => (busy = busy.catch(() => {}).then(job));
  return {
    show: (jpeg) => queue(async () => {
      if (!(await exists(note))) {
        const before = await (mac ? osascript(READ_MAC) : powershell(LOCK_WIN, { MOONSLEEVE_READ: '1' }));
        // Moving Apple wallpapers aren't a file, so keep the system's own description of them too.
        const plain = !mac || !/aerials|dynamic|shuffle|color/i.test(await readFile(STORE, 'latin1').catch(() => ''));
        if (mac) await copyFile(STORE, backup).catch(() => {});
        await writeFile(note, JSON.stringify({ before, plain }));
      }
      // A new name each time: both systems keep showing the old picture when only the file's content changes.
      const file = path.join(folder, `lock-${Date.now()}-${count++}.jpg`); await writeFile(file, jpeg); await setImage(file);
      for (const f of await readdir(folder)) if (/^lock-.*\.jpg$/.test(f) && f !== path.basename(file)) await unlink(path.join(folder, f)).catch(() => {});
    }),
    restore: () => queue(async () => {
      if (!(await exists(note))) return;
      const { before, plain } = JSON.parse(await readFile(note, 'utf8'));
      if (before && plain && (await exists(before))) await setImage(before);
      else if (mac && (await exists(backup))) { await copyFile(backup, STORE); await new Promise((r) => execFile('/usr/bin/killall', ['WallpaperAgent'], () => r())); }
      await unlink(note);
    }),
  };
}
