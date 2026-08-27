import { AvatarState } from '@mario-office/shared';

const PRIORITY: Record<string, number> = {
  idle: 0,
  focused: 10,
  thinking: 20,
  editing: 30,
  testing: 40,
  blocked: 50,
  celebrating: 60,
};

// A lower-priority state must wait this long before replacing the
// current one — stops avatars flickering during event bursts.
const MIN_DISPLAY_MS = 2000;

type Signal = { priority: number; expiresAt: number };

export class AvatarFSM {
  private signals = new Map<AvatarState, Signal>();
  private current: AvatarState = 'idle';
  private changedAt = 0;

  signal(state: AvatarState, ttlMs: number, now: number) {
    this.signals.set(state, {
      priority: PRIORITY[state] ?? 0,
      expiresAt: now + ttlMs,
    });
  }

  clear(state: AvatarState) {
    this.signals.delete(state);
  }

  state(now: number): AvatarState {
    let best: AvatarState = 'idle';
    let bestP = -1;
    for (const [s, sig] of this.signals) {
      if (sig.expiresAt <= now) {
        this.signals.delete(s);
        continue;
      }
      if (sig.priority > bestP) {
        best = s;
        bestP = sig.priority;
      }
    }
    if (best !== this.current) {
      const canSwitch =
        bestP > (PRIORITY[this.current] ?? 0) ||
        now - this.changedAt >= MIN_DISPLAY_MS;
      if (canSwitch) {
        this.current = best;
        this.changedAt = now;
      }
    }
    return this.current;
  }
}
