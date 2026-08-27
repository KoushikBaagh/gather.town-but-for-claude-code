import Dashboard from './dashboard/Dashboard';
import GameCanvas from './game/GameCanvas';
import { useOffice } from './store';

export default function App() {
  const connected = useOffice((s) => s.connected);
  return (
    <div className="flex h-screen bg-black text-slate-100 font-mono">
      <div className="flex-1 flex flex-col min-w-0">
        <header className="px-4 py-3 flex items-center gap-4 bg-[#e7523c] border-b-4 border-[#883000]">
          <h1 className="font-pixel text-sm text-white [text-shadow:2px_2px_0_#883000]">
            🍄 MARIO OFFICE
          </h1>
          <span
            className={`font-pixel text-[9px] ${connected ? 'text-[#a7f070]' : 'text-yellow-200'}`}
          >
            {connected ? '● LIVE' : '○ OFFLINE'}
          </span>
        </header>
        <div className="flex-1 min-h-0">
          <GameCanvas />
        </div>
      </div>
      <Dashboard />
    </div>
  );
}
