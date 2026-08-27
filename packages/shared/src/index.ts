// Shared event contract + constants for collector, server and web.

export const SERVER_PORT = 7777;
export const HOOK_PORT = 7717;
export const FRAME_INTERVAL_MS = 250;
export const HEARTBEAT_INTERVAL_MS = 10_000;
export const AWAY_AFTER_MS = 35_000;

export type EventKind =
  | 'session_start'
  | 'tool_use'
  | 'tokens'
  | 'stop'
  | 'permission_wait'
  | 'app_focus'
  | 'git_state'
  | 'heartbeat';

export interface ArcadeEvent {
  // `${collectorId}:${seq}` — the dedupe key
  id: string;
  collectorId: string;
  // monotonic per collector; ordering + gap detection
  seq: number;
  ts: number;
  dev: string;
  kind: EventKind;
  payload: Record<string, any>;
  // true for scripted demo devs — activity shows, usage never counts
  demo?: boolean;
}

export interface TokensPayload {
  model: string;
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
}

export type AvatarState =
  | 'away'
  | 'idle'
  | 'focused'
  | 'thinking'
  | 'editing'
  | 'testing'
  | 'blocked'
  | 'celebrating';

export interface DevSnapshot {
  dev: string;
  demo: boolean;
  state: AvatarState;
  online: boolean;
  // smoothed events/sec, drives avatar animation speed
  intensity: number;
  feed: string[];
  tokensLastHour: number;
  tokensPerMinute: number[];
  today: {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    cost: number;
    sessions: number;
  };
  cacheHitRate: number;
  session: { mean: number; stddev: number; count: number; lastZ: number | null };
}

export interface Frame {
  ts: number;
  devs: DevSnapshot[];
}

// USD per million tokens, Anthropic list prices.
// cacheWrite uses the 1h-TTL rate (2x input) since Claude Code caches at 1h.
export const MODEL_PRICING: Record<
  string,
  { in: number; out: number; cacheRead: number; cacheWrite: number }
> = {
  fable: { in: 10, out: 50, cacheRead: 1.0, cacheWrite: 20 },
  mythos: { in: 10, out: 50, cacheRead: 1.0, cacheWrite: 20 },
  opus: { in: 5, out: 25, cacheRead: 0.5, cacheWrite: 10 },
  sonnet: { in: 3, out: 15, cacheRead: 0.3, cacheWrite: 6 },
  haiku: { in: 1, out: 5, cacheRead: 0.1, cacheWrite: 2 },
  default: { in: 3, out: 15, cacheRead: 0.3, cacheWrite: 6 },
};

export function priceFor(model: string) {
  const m = (model || '').toLowerCase();
  for (const key of Object.keys(MODEL_PRICING)) {
    if (key !== 'default' && m.includes(key)) return MODEL_PRICING[key];
  }
  return MODEL_PRICING.default;
}

export function eventCost(p: TokensPayload): number {
  const rate = priceFor(p.model);
  return (
    ((p.input || 0) * rate.in +
      (p.output || 0) * rate.out +
      (p.cacheRead || 0) * rate.cacheRead +
      (p.cacheWrite || 0) * rate.cacheWrite) /
    1_000_000
  );
}
