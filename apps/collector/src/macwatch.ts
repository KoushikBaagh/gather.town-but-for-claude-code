import { exec } from 'child_process';
import { Uplink } from './uplink';

// Samples the frontmost macOS app every 5s. Opt-in with WATCH_APPS=1
// (needs Accessibility permission for System Events the first time).
export function startMacWatch(uplink: Uplink) {
  let lastApp = '';
  setInterval(() => {
    exec(
      `osascript -e 'tell application "System Events" to get name of first process whose frontmost is true'`,
      (err, stdout) => {
        if (err) return;
        const app = stdout.trim();
        if (app && app !== lastApp) {
          lastApp = app;
          uplink.send('app_focus', { app });
        }
      },
    );
  }, 5000);
}
