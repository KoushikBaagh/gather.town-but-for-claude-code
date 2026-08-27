import * as http from 'http';
import { HOOK_PORT } from '@mario-office/shared';
import { Uplink } from './uplink';

// Claude Code hooks POST their stdin JSON here (settings.json snippet
// in the README). This is the real-time path; the tailer is catch-up.
export function startHookServer(uplink: Uplink) {
  const server = http.createServer((req, res) => {
    if (req.method !== 'POST') {
      res.writeHead(404);
      return res.end();
    }
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      res.writeHead(200);
      res.end('ok');
      try {
        handle(JSON.parse(body), uplink);
      } catch {
        // malformed hook payload, ignore
      }
    });
  });
  server.listen(HOOK_PORT, '127.0.0.1', () =>
    console.log(`[hooks] listening on 127.0.0.1:${HOOK_PORT}`),
  );
}

function handle(hook: any, uplink: Uplink) {
  switch (hook.hook_event_name) {
    case 'SessionStart':
      return uplink.send('session_start', { cwd: hook.cwd });
    case 'Stop':
      return uplink.send('stop', {});
    case 'PostToolUse':
    case 'PreToolUse':
      return uplink.send('tool_use', {
        tool: hook.tool_name,
        file: hook.tool_input?.file_path,
        detail:
          typeof hook.tool_input?.command === 'string'
            ? hook.tool_input.command.slice(0, 120)
            : undefined,
      });
    case 'Notification': {
      const msg = String(hook.message ?? '');
      if (/permission|approv/i.test(msg)) {
        return uplink.send('permission_wait', { detail: msg.slice(0, 140) });
      }
      return;
    }
  }
}
