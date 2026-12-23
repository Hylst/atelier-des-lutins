import { useEffect, useRef, useState } from 'react';
import { Hud } from './components/Hud';
import { Game, type UIState } from './game/engine';

export default function App() {
  const mountRef = useRef<HTMLDivElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [ui, setUi] = useState<UIState | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!mountRef.current || !popupRef.current) return;
    let g: Game;
    try {
      g = new Game(mountRef.current, popupRef.current);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      return;
    }
    setGame(g);
    if (new URLSearchParams(window.location.search).has('debug')) (window as unknown as { __game: Game }).__game = g;
    const unsub = g.subscribe(setUi);
    return () => {
      unsub();
      g.dispose();
      setGame(null);
    };
  }, []);

  return (
    <main aria-label="L'Atelier des Lutins" className="fixed inset-0 overflow-hidden bg-[#070e24]">
      <div ref={mountRef} className="absolute inset-0" />
      <div ref={popupRef} className="pointer-events-none absolute inset-0 overflow-hidden" />
      {game && ui && <Hud game={game} ui={ui} />}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-white">
          <div className="st-wood max-w-md p-6">
            <div className="mb-2 text-xl font-black">WebGL indisponible</div>
            <div className="text-sm opacity-80">{error}</div>
          </div>
        </div>
      )}
    </main>
  );
}
