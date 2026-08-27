import { Injectable } from '@nestjs/common';
import {
  ArcadeEvent,
  AWAY_AFTER_MS,
  DevSnapshot,
  eventCost,
  TokensPayload,
} from '@mario-office/shared';
import { AvatarFSM } from './avatar-fsm';
import { Ewma } from './ewma';
import { RingBuffer } from './ring-buffer';
import { TimeWheel } from './time-wheel';
import { Welford } from './welford';

interface DevState {
  dev: string;
  demo: boolean;
  fsm: AvatarFSM;
  feed: RingBuffer<string>;
  tokensWheel: TimeWheel;
  intensity: Ewma;
  eventsSinceTick: number;
  lastSeen: number;
  dayKey: string;
  today: DevSnapshot['today'];
  sessionTokens: number;
  sessionStats: Welford;
  lastZ: number | null;
}

@Injectable()
export class AggregatorService {
  private devs = new Map<string, DevState>();
  private dirty = false;

  apply(ev: ArcadeEvent) {
    const d = this.get(ev.dev);
    const now = Date.now();
    if (ev.demo) d.demo = true;
    d.lastSeen = now;
    d.eventsSinceTick++;
    this.rollDay(d, now);

    switch (ev.kind) {
      case 'session_start': {
        d.today.sessions++;
        d.sessionTokens = 0;
        d.fsm.signal('focused', 60_000, now);
        const where = ev.payload.cwd ? ` in ${shortPath(String(ev.payload.cwd))}` : '';
        this.say(d, `▶ started a Claude session${where}`, now);
        break;
      }
      case 'tool_use': {
        const tool = String(ev.payload.tool ?? 'tool');
        const file = ev.payload.file ? shortPath(String(ev.payload.file)) : '';
        d.fsm.clear('blocked');
        if (tool === 'Edit' || tool === 'Write' || tool === 'NotebookEdit') {
          d.fsm.signal('editing', 8_000, now);
          this.say(d, `🔨 editing ${file || 'code'}`, now);
        } else if (
          tool === 'Bash' &&
          /test|vitest|jest|pytest/i.test(String(ev.payload.detail ?? ''))
        ) {
          d.fsm.signal('testing', 10_000, now);
          this.say(d, `🧪 running tests`, now);
        } else {
          d.fsm.signal('thinking', 5_000, now);
          if (file) this.say(d, `🔎 ${tool} ${file}`, now);
        }
        break;
      }
      case 'tokens': {
        // demo devs never accumulate usage, even if a tokens event slips in
        if (d.demo) break;
        const p = ev.payload as TokensPayload;
        const total =
          (p.input || 0) + (p.output || 0) + (p.cacheRead || 0) + (p.cacheWrite || 0);
        d.tokensWheel.add(total, now);
        d.today.input += p.input || 0;
        d.today.output += p.output || 0;
        d.today.cacheRead += p.cacheRead || 0;
        d.today.cacheWrite += p.cacheWrite || 0;
        d.today.cost += eventCost(p);
        d.sessionTokens += total;
        d.fsm.signal('thinking', 5_000, now);
        break;
      }
      case 'stop': {
        if (d.sessionTokens > 0) {
          d.sessionStats.add(d.sessionTokens);
          d.lastZ = d.sessionStats.count > 2 ? d.sessionStats.z(d.sessionTokens) : null;
        }
        d.sessionTokens = 0;
        d.fsm.signal('celebrating', 4_000, now);
        this.say(d, `✅ finished a session`, now);
        break;
      }
      case 'permission_wait': {
        d.fsm.signal('blocked', 30_000, now);
        this.say(d, `⛔ ${String(ev.payload.detail ?? 'waiting for permission')}`, now);
        break;
      }
      case 'app_focus': {
        d.fsm.signal('focused', 30_000, now);
        this.say(d, `👀 switched to ${ev.payload.app}`, now);
        break;
      }
      case 'git_state': {
        this.say(d, `🌿 on ${ev.payload.branch}`, now);
        break;
      }
      case 'heartbeat': {
        // liveness only, not activity
        d.eventsSinceTick--;
        break;
      }
    }
    this.dirty = true;
  }

  hasDirty() {
    return this.dirty;
  }

  clearDirty() {
    this.dirty = false;
  }

  snapshot(): DevSnapshot[] {
    const now = Date.now();
    const out: DevSnapshot[] = [];
    for (const d of this.devs.values()) {
      const online = now - d.lastSeen < AWAY_AFTER_MS;
      // events since last frame → smoothed intensity
      const intensity = d.intensity.update(d.eventsSinceTick);
      d.eventsSinceTick = 0;
      const denom = d.today.cacheRead + d.today.input;
      out.push({
        dev: d.dev,
        demo: d.demo,
        state: online ? d.fsm.state(now) : 'away',
        online,
        intensity: Math.round(intensity * 100) / 100,
        feed: d.feed.last(6),
        tokensLastHour: d.tokensWheel.total(now),
        tokensPerMinute: d.tokensWheel.series(now),
        today: { ...d.today, cost: Math.round(d.today.cost * 10000) / 10000 },
        cacheHitRate: denom > 0 ? d.today.cacheRead / denom : 0,
        session: {
          mean: Math.round(d.sessionStats.mean()),
          stddev: Math.round(d.sessionStats.stddev()),
          count: d.sessionStats.count,
          lastZ: d.lastZ === null ? null : Math.round(d.lastZ * 100) / 100,
        },
      });
    }
    return out;
  }

  private get(dev: string): DevState {
    let d = this.devs.get(dev);
    if (!d) {
      d = {
        dev,
        demo: false,
        fsm: new AvatarFSM(),
        feed: new RingBuffer<string>(256),
        tokensWheel: new TimeWheel(60, 60_000),
        intensity: new Ewma(0.3),
        eventsSinceTick: 0,
        lastSeen: 0,
        dayKey: new Date().toDateString(),
        today: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, sessions: 0 },
        sessionTokens: 0,
        sessionStats: new Welford(),
        lastZ: null,
      };
      this.devs.set(dev, d);
    }
    return d;
  }

  private rollDay(d: DevState, now: number) {
    const key = new Date(now).toDateString();
    if (key !== d.dayKey) {
      d.dayKey = key;
      d.today = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, sessions: 0 };
    }
  }

  private say(d: DevState, text: string, now: number) {
    const t = new Date(now);
    const hh = String(t.getHours()).padStart(2, '0');
    const mm = String(t.getMinutes()).padStart(2, '0');
    d.feed.push(`[${hh}:${mm}] ${text}`);
  }
}

function shortPath(p: string): string {
  const parts = p.split('/').filter(Boolean);
  return parts.slice(-2).join('/');
}
