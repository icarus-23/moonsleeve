import { execFile } from 'node:child_process';

export const SEP = '\u001f';

export function osascript(script, args = []) {
  return new Promise((resolve, reject) => {
    execFile('/usr/bin/osascript', ['-e', script, ...args], { timeout: 60000 }, (err, out, stderr) => {
      if (!err) return resolve(out.replace(/\n$/, ''));
      const e = new Error(stderr || err.message);
      e.denied = /-1743|-1744/.test(stderr); // macOS: "not allowed to send Apple events"
      reject(e);
    });
  });
}

export const isRunning = (name) => new Promise((resolve) => {
  execFile('/usr/bin/pgrep', ['-x', name], (err) => resolve(!err));
});
