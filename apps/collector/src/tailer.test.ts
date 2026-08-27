import { describe, expect, it } from 'vitest';
import { parseTranscriptLine, UsageDeduper } from './tailer';

const line = (id: string, output: number) =>
  JSON.stringify({
    type: 'assistant',
    message: {
      id,
      model: 'claude-fable-5',
      usage: {
        input_tokens: 12,
        output_tokens: output,
        cache_read_input_tokens: 9000,
        cache_creation_input_tokens: 50,
      },
    },
  });

describe('parseTranscriptLine', () => {
  it('extracts id and usage from assistant messages', () => {
    expect(parseTranscriptLine(line('msg_1', 340))).toEqual({
      id: 'msg_1',
      usage: {
        model: 'claude-fable-5',
        input: 12,
        output: 340,
        cacheRead: 9000,
        cacheWrite: 50,
      },
    });
  });

  it('ignores non-assistant lines, blanks and broken JSON', () => {
    expect(parseTranscriptLine('')).toBeNull();
    expect(parseTranscriptLine('{not json')).toBeNull();
    expect(
      parseTranscriptLine(JSON.stringify({ type: 'user', message: { usage: { input_tokens: 5 } } })),
    ).toBeNull();
    expect(parseTranscriptLine(JSON.stringify({ type: 'assistant', message: {} }))).toBeNull();
  });
});

describe('UsageDeduper', () => {
  it('counts a message once even when written as several lines', () => {
    const d = new UsageDeduper();
    // first line of the message: full usage counts
    const first = d.delta('msg_1', parseTranscriptLine(line('msg_1', 100))!.usage);
    expect(first?.output).toBe(100);
    expect(first?.cacheRead).toBe(9000);
    // repeated line, same usage: nothing new
    expect(d.delta('msg_1', parseTranscriptLine(line('msg_1', 100))!.usage)).toBeNull();
    // later line of same message with grown output: only the delta
    const grown = d.delta('msg_1', parseTranscriptLine(line('msg_1', 250))!.usage);
    expect(grown?.output).toBe(150);
    expect(grown?.cacheRead).toBe(0);
  });

  it('new message id counts in full again', () => {
    const d = new UsageDeduper();
    d.delta('msg_1', parseTranscriptLine(line('msg_1', 100))!.usage);
    const next = d.delta('msg_2', parseTranscriptLine(line('msg_2', 40))!.usage);
    expect(next?.output).toBe(40);
    expect(next?.cacheRead).toBe(9000);
  });

  it('missing ids pass through unchanged', () => {
    const d = new UsageDeduper();
    const usage = { model: 'x', input: 1, output: 2, cacheRead: 3, cacheWrite: 4 };
    expect(d.delta(null, usage)).toEqual(usage);
    expect(d.delta(null, usage)).toEqual(usage);
  });
});
