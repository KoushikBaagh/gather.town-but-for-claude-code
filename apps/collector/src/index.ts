import * as os from 'os';
import { HEARTBEAT_INTERVAL_MS } from '@mario-office/shared';
import { startHookServer } from './hookserver';
import { startMacWatch } from './macwatch';
import { Tailer } from './tailer';
import { Uplink } from './uplink';

const dev = process.env.DEV_NAME ?? os.userInfo().username;
const serverUrl = process.env.SERVER_URL ?? 'http://localhost:7777';

const uplink = new Uplink(serverUrl, dev);
new Tailer(uplink).start();
startHookServer(uplink);
if (process.env.WATCH_APPS) startMacWatch(uplink);
setInterval(() => uplink.send('heartbeat', {}), HEARTBEAT_INTERVAL_MS);

console.log(`[collector] up as "${dev}" -> ${serverUrl}`);
