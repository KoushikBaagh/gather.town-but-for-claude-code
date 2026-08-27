import { Area, AreaChart, ResponsiveContainer, Tooltip } from 'recharts';
import { AvatarState, DevSnapshot } from '@mario-office/shared';
import { useOffice } from '../store';

const STATE_META: Record<AvatarState, { emoji: string; label: string; cls: string }> = {
  away: { emoji: '💤', label: 'away', cls: 'text-slate-500' },
  idle: { emoji: '☕', label: 'idle', cls: 'text-slate-400' },
  focused: { emoji: '👀', label: 'focused', cls: 'text-sky-400' },
  thinking: { emoji: '🤔', label: 'thinking', cls: 'text-indigo-400' },
  editing: { emoji: '🔨', label: 'editing', cls: 'text-amber-400' },
  testing: { emoji: '🧪', label: 'testing', cls: 'text-emerald-400' },
  blocked: { emoji: '⛔', label: 'blocked', cls: 'text-red-400' },
  celebrating: { emoji: '🎉', label: 'shipped', cls: 'text-yellow-300' },
};

const fmt = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;

export default function Dashboard() {
  const devs = useOffice((s) => Object.values(s.devs));
  // real devs first (by cost), demo devs at the bottom; totals exclude demos
  const sorted = [...devs].sort(
    (a, b) => Number(a.demo) - Number(b.demo) || b.today.cost - a.today.cost,
  );
  const real = devs.filter((d) => !d.demo);
  const teamCost = real.reduce((a, d) => a + d.today.cost, 0);
  const teamTokens = real.reduce(
    (a, d) => a + d.today.input + d.today.output + d.today.cacheRead + d.today.cacheWrite,
    0,
  );

  return (
    <aside className="w-[380px] shrink-0 border-l border-slate-800 overflow-y-auto p-3 space-y-3">
      <div className="flex gap-3">
        <StatTile label="team cost today" value={`$${teamCost.toFixed(2)}`} />
        <StatTile label="tokens today" value={fmt(teamTokens)} />
      </div>
      {sorted.map((d) => (
        <DevCard key={d.dev} d={d} />
      ))}
      {sorted.length === 0 && (
        <p className="text-slate-500 text-xs">
          No devs yet — start a collector or `npm run fake`.
        </p>
      )}
    </aside>
  );
}

function StatTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex-1 bg-slate-900 rounded-lg px-3 py-2 border border-slate-800">
      <div className="font-pixel text-[8px] uppercase text-slate-500">{label}</div>
      <div className="text-xl font-bold text-slate-100">{value}</div>
    </div>
  );
}

function DevCard({ d }: { d: DevSnapshot }) {
  const meta = STATE_META[d.state];
  const cachePct = Math.round(d.cacheHitRate * 100);
  const spark = d.tokensPerMinute.map((v, i) => ({ i, v }));
  const tokensToday = d.today.input + d.today.output + d.today.cacheRead + d.today.cacheWrite;

  // demo devs show activity only — no usage numbers to confuse the board
  if (d.demo) {
    return (
      <div className="bg-slate-900 rounded-lg border border-slate-800 border-dashed p-3 space-y-2 opacity-80">
        <div className="flex items-center justify-between">
          <span className="font-pixel text-[11px] text-slate-300">{d.dev}</span>
          <span className="flex items-center gap-2">
            <span className="font-pixel text-[8px] px-1.5 py-0.5 rounded bg-amber-900/60 text-amber-300">
              DEMO
            </span>
            <span className={`text-xs ${meta.cls}`}>
              {meta.emoji} {meta.label}
            </span>
          </span>
        </div>
        <div className="text-[10px] text-slate-500 space-y-0.5">
          {d.feed.slice(-3).map((f, i) => (
            <div key={i} className="truncate">
              {f}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-slate-900 rounded-lg border border-slate-800 p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-pixel text-[11px] text-slate-100">{d.dev}</span>
        <span className={`text-xs ${meta.cls}`}>
          {meta.emoji} {meta.label}
        </span>
      </div>

      <div className="flex gap-4 text-xs text-slate-400">
        <span>
          cost <b className="text-slate-100">${d.today.cost.toFixed(2)}</b>
        </span>
        <span>
          tokens <b className="text-slate-100">{fmt(tokensToday)}</b>
        </span>
        <span>
          sessions <b className="text-slate-100">{d.today.sessions}</b>
        </span>
      </div>

      <div className="h-11 -mx-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={spark} margin={{ top: 2, right: 4, bottom: 0, left: 4 }}>
            <Tooltip
              cursor={{ stroke: '#475569', strokeWidth: 1 }}
              content={({ payload }) =>
                payload?.length ? (
                  <div className="bg-slate-800 text-slate-100 text-[10px] px-2 py-1 rounded border border-slate-700">
                    {fmt(payload[0].value as number)} tok/min
                  </div>
                ) : null
              }
            />
            <Area type="monotone" dataKey="v" stroke="#fbbf24" strokeWidth={2} fill="#fbbf24" fillOpacity={0.15} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="space-y-1">
        <div className="flex justify-between text-[10px] text-slate-500">
          <span>cache hits (cheap tokens)</span>
          <span className="text-slate-300">{cachePct}%</span>
        </div>
        <div className="h-1.5 bg-slate-800 rounded overflow-hidden">
          <div className="h-full bg-emerald-500" style={{ width: `${cachePct}%` }} />
        </div>
      </div>

      {d.session.lastZ !== null && (
        <div className="text-[10px] text-slate-400">
          last session vs their norm:{' '}
          <span className={d.session.lastZ > 1 ? 'text-red-400' : 'text-emerald-400'}>
            {d.session.lastZ > 0 ? '+' : ''}
            {d.session.lastZ}σ
          </span>{' '}
          (mean {fmt(d.session.mean)} tok over {d.session.count} sessions)
        </div>
      )}

      <div className="text-[10px] text-slate-500 space-y-0.5">
        {d.feed.slice(-3).map((f, i) => (
          <div key={i} className="truncate">
            {f}
          </div>
        ))}
      </div>
    </div>
  );
}
