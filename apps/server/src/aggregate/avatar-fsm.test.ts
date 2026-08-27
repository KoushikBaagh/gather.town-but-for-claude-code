import { describe, expect, it } from 'vitest';
import { AvatarFSM } from './avatar-fsm';

describe('AvatarFSM', () => {
  it('higher priority wins immediately', () => {
    const f = new AvatarFSM();
    f.signal('thinking', 5000, 0);
    expect(f.state(0)).toBe('thinking');
    f.signal('blocked', 30000, 100);
    expect(f.state(100)).toBe('blocked');
  });

  it('lower priority waits out the minimum display time', () => {
    const f = new AvatarFSM();
    f.signal('editing', 10000, 0);
    expect(f.state(0)).toBe('editing');
    f.signal('thinking', 10000, 500);
    // editing shown at t=0, thinking is lower priority → still editing
    expect(f.state(500)).toBe('editing');
    // after min display, editing signal still alive and higher — stays
    expect(f.state(3000)).toBe('editing');
  });

  it('falls back when signals expire', () => {
    const f = new AvatarFSM();
    f.signal('editing', 1000, 0);
    expect(f.state(0)).toBe('editing');
    expect(f.state(5000)).toBe('idle');
  });

  it('cleared signals stop applying', () => {
    const f = new AvatarFSM();
    f.signal('blocked', 30000, 0);
    expect(f.state(0)).toBe('blocked');
    f.clear('blocked');
    f.signal('editing', 8000, 2500);
    expect(f.state(2500)).toBe('editing');
  });
});
