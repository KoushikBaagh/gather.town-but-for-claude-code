import * as chokidar from 'chokidar';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { TokensPayload } from '@mario-office/shared';
import { Uplink } from './uplink';

const STATE_DIR = path.join(os.homedir(), '.mario-office');
const OFFSETS_FILE = path.join(STATE_DIR, 'offsets.json');

// One transcript line → message id + usage if it's an assistant message
// carrying usage, otherwise null.
export function parseTranscriptLine(
  line: string,
): { id: string | null; usage: TokensPayload } | null {
  if (!line.trim()) return null;
  let obj: any;
  try {
    obj = JSON.parse(line);
  } catch {
    return null;
  }
  if (obj?.type && obj.type !== 'assistant') return null;
  const usage = obj?.message?.usage ?? obj?.usage;
  if (!usage || typeof usage !== 'object') return null;
  return {
    id: obj?.message?.id ?? null,
    usage: {
      model: obj?.message?.model ?? 'unknown',
      input: usage.input_tokens ?? 0,
      output: usage.output_tokens ?? 0,
      cacheRead: usage.cache_read_input_tokens ?? 0,
      cacheWrite: usage.cache_creation_input_tokens ?? 0,
    },
  };
}

// One assistant message is written as several JSONL lines (one per content
// block), each repeating the same usage. Track per-file message ids and send
// only the delta, so a message is counted exactly once.
export class UsageDeduper {
  private last: { id: string; sent: TokensPayload } | null = null;

  delta(id: string | null, usage: TokensPayload): TokensPayload | null {
    if (!id || this.last?.id !== id) {
      this.last = id ? { id, sent: { ...usage } } : null;
      return usage;
    }
    const prev = this.last.sent;
    const d: TokensPayload = {
      model: usage.model,
      input: Math.max(0, usage.input - prev.input),
      output: Math.max(0, usage.output - prev.output),
      cacheRead: Math.max(0, usage.cacheRead - prev.cacheRead),
      cacheWrite: Math.max(0, usage.cacheWrite - prev.cacheWrite),
    };
    prev.input = Math.max(prev.input, usage.input);
    prev.output = Math.max(prev.output, usage.output);
    prev.cacheRead = Math.max(prev.cacheRead, usage.cacheRead);
    prev.cacheWrite = Math.max(prev.cacheWrite, usage.cacheWrite);
    return d.input || d.output || d.cacheRead || d.cacheWrite ? d : null;
  }
}

// Tails Claude Code transcript JSONLs. Byte offsets are persisted, so
// we only ever read new bytes and restarts resume where they left off.
export class Tailer {
  private offsets: Record<string, number> = {};
  private carry: Record<string, string> = {};
  private dedupers: Record<string, UsageDeduper> = {};
  private saveTimer?: NodeJS.Timeout;

  constructor(
    private uplink: Uplink,
    private projectsDir = path.join(os.homedir(), '.claude', 'projects'),
  ) {}

  start() {
    fs.mkdirSync(STATE_DIR, { recursive: true });
    try {
      this.offsets = JSON.parse(fs.readFileSync(OFFSETS_FILE, 'utf8'));
    } catch {
      this.offsets = {};
    }
    const watcher = chokidar.watch(this.projectsDir, {
      ignoreInitial: false,
      depth: 3,
    });
    watcher.on('add', (f) => this.safe(() => this.onAdd(f)));
    watcher.on('change', (f) => this.safe(() => this.readNew(f)));
    console.log('[tailer] watching', this.projectsDir);
  }

  private isTranscript(f: string) {
    return f.endsWith('.jsonl');
  }

  private onAdd(f: string) {
    if (!this.isTranscript(f)) return;
    if (this.offsets[f] == null) {
      // first sight: skip history unless BACKFILL=1 asked for it
      this.offsets[f] = process.env.BACKFILL ? 0 : fs.statSync(f).size;
      this.persistOffsets();
      if (process.env.BACKFILL) this.readNew(f);
    } else {
      // known file: catch up on bytes written while we were down
      this.readNew(f);
    }
  }

  private readNew(f: string) {
    if (!this.isTranscript(f)) return;
    const size = fs.statSync(f).size;
    const offset = this.offsets[f] ?? 0;
    if (size <= offset) return;
    const fd = fs.openSync(f, 'r');
    const buf = Buffer.alloc(size - offset);
    fs.readSync(fd, buf, 0, buf.length, offset);
    fs.closeSync(fd);
    this.offsets[f] = size;
    this.persistOffsets();

    const text = (this.carry[f] ?? '') + buf.toString('utf8');
    const lines = text.split('\n');
    // last piece may be a half-written line — carry it to the next read
    this.carry[f] = lines.pop() ?? '';
    const deduper = (this.dedupers[f] ??= new UsageDeduper());
    for (const line of lines) {
      const parsed = parseTranscriptLine(line);
      if (!parsed) continue;
      const delta = deduper.delta(parsed.id, parsed.usage);
      if (delta) this.uplink.send('tokens', delta as any);
    }
  }

  private persistOffsets() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = undefined;
      fs.writeFile(OFFSETS_FILE, JSON.stringify(this.offsets), () => {});
    }, 1000);
  }

  private safe(fn: () => void) {
    try {
      fn();
    } catch {
      // file vanished mid-read etc — next change event catches up
    }
  }
}
