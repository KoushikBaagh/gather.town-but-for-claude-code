# 🍄 Mario Office

A Mario-style live office where every developer is a pixel avatar. Avatars animate
and pop speech bubbles in real time from what Claude Code is doing on each dev's
Mac, while a dashboard tracks token spend, cost and cache efficiency — FinOps for
AI coding, wrapped in a game.

## How it works

```
each dev Mac                          server (NestJS :7777)              browser
─────────────                         ──────────────────────             ────────
Claude Code hooks ──POST :7717──►                                        Phaser office
transcript JSONLs ──tail───────►  collector ──WS──► ingest → aggregate ──WS──► + dashboard
frontmost app (opt) ──sample───►                    (dedupe, time-wheel,
                                                     Welford, avatar FSM)
```

- **collector** (`apps/collector`) — tails `~/.claude/projects/**/*.jsonl` for token
  usage (byte-offset resume, only new bytes ever read), receives Claude Code hook
  events on `127.0.0.1:7717`, and ships everything to the server over a resumable,
  seq-numbered WebSocket. Nothing is lost on reconnect; nothing is double-counted.
- **server** (`apps/server`) — dedupes (LRU set), aggregates per dev with O(1)
  hot-path structures (ring buffer feed, time-wheel sliding windows, Welford
  session stats, EWMA intensity, avatar state machine with hysteresis), and
  broadcasts coalesced 250ms diff frames. Optional Mongo history via `MONGO_URI`.
- **web** (`apps/web`) — Phaser 3 office scene + React dashboard (cost, tokens,
  cache-hit rate, per-session z-scores).

## Run it

```bash
npm install          # also builds the shared package

npm run server       # terminal 1 — hub on :7777
npm run web          # terminal 2 — UI on :5173
npm run fake         # terminal 3 — 3 scripted fake devs (demo safety net)

# on each real dev machine:
DEV_NAME=Koushik npm run collector
```

Collector env: `DEV_NAME` (display name), `SERVER_URL` (default
`http://localhost:7777`), `WATCH_APPS=1` (frontmost-app sampling),
`BACKFILL=1` (ingest full transcript history on first run).

## Wire up Claude Code hooks (real-time path)

Add to `~/.claude/settings.json` — every hook just POSTs its stdin JSON to the
local collector:

```json
{
  "hooks": {
    "SessionStart": [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -X POST --data-binary @- -H 'Content-Type: application/json' http://127.0.0.1:7717/hook" }] }],
    "PostToolUse":  [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -X POST --data-binary @- -H 'Content-Type: application/json' http://127.0.0.1:7717/hook" }] }],
    "Stop":         [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -X POST --data-binary @- -H 'Content-Type: application/json' http://127.0.0.1:7717/hook" }] }],
    "Notification": [{ "hooks": [{ "type": "command", "command": "curl -s -m 1 -X POST --data-binary @- -H 'Content-Type: application/json' http://127.0.0.1:7717/hook" }] }]
  }
}
```

Token usage needs no hooks at all — it's read straight from the transcript files.

## Tests

```bash
npm test    # vitest: time-wheel, Welford, FSM hysteresis, ring buffer, JSONL parser
```

## Scaling story (the pitch slide)

All state is per-dev and independent: shard collectors across servers by dev
(consistent hashing), fan frames out through Redis pub/sub, swap the sorted
leaderboard for a size-K min-heap. The hot path is already O(1) per event with
bounded memory — a dev emitting 10,000 events/hour costs the same as one emitting 10.

## Positioning

Team-visible AI observability + token FinOps, **opt-in** — the team watches the
office together, the org sees aggregate spend and cache efficiency. Not
surveillance: no keystrokes, no screen contents, no private prompts.

Pixel art: use original / free packs (Kenney.nl, itch.io) — not Nintendo's sprites.
