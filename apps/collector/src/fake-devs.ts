// Scripted fake devs so the office is alive without real collectors.
// Also the stage-demo safety net.
import { HEARTBEAT_INTERVAL_MS } from '@mario-office/shared';
import { Uplink } from './uplink';

const serverUrl = process.env.SERVER_URL ?? 'http://localhost:7777';

const CAST = [
  { dev: 'Peach', files: ['checkout/cart.service.ts', 'checkout/pay.controller.ts', 'checkout/refund.ts'] },
  { dev: 'Luigi', files: ['ramp/kyc.flow.ts', 'ramp/webhooks.ts', 'ramp/quote.service.ts'] },
  { dev: 'Toad', files: ['admin/reports.tsx', 'admin/orders.table.tsx'] },
];

for (const c of CAST) {
  const uplink = new Uplink(serverUrl, c.dev, true);
  setInterval(() => uplink.send('heartbeat', {}), HEARTBEAT_INTERVAL_MS);
  void runLoop(uplink, c.files);
}

async function runLoop(uplink: Uplink, files: string[]) {
  while (true) {
    uplink.send('session_start', { cwd: '~/work/demo' });
    const steps = 3 + Math.floor(Math.random() * 5);
    for (let i = 0; i < steps; i++) {
      const file = files[Math.floor(Math.random() * files.length)];
      const roll = Math.random();
      // demo devs show activity only — no tokens events, so no fake usage
      if (roll < 0.5) uplink.send('tool_use', { tool: 'Edit', file });
      else if (roll < 0.7) uplink.send('tool_use', { tool: 'Read', file });
      else if (roll < 0.85) uplink.send('tool_use', { tool: 'Bash', detail: 'npm test' });
      else uplink.send('permission_wait', { detail: 'Bash wants to run: npm run deploy' });
      await sleep(rnd(1500, 6000));
    }
    uplink.send('stop', {});
    await sleep(rnd(4000, 12000));
  }
}

function rnd(a: number, b: number) {
  return a + Math.floor(Math.random() * (b - a));
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
