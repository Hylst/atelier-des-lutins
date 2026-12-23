import { useEffect, useState, type ReactNode } from 'react';
import {
  COLOR_CSS,
  COLOR_LABEL,
  COSTS,
  DIFFICULTIES,
  DIFFICULTY_ORDER,
  DIR_ARROWS,
  DIR_NAMES,
  KIND_LABEL,
  MAT_LABEL,
  MAT_VARIANTS,
  NIGHTS,
  PAINT_VARIANTS,
  TOY_LABEL,
  TUNE,
  fmtClock,
  type Col,
  type Kind,
} from '../game/constants';
import type { Game, ToolId, UIOrder, UIState } from '../game/engine';
import type { FilterKey, OutRel, SorterConfig } from '../game/sim';
import {
  BearIcon,
  CatapultIcon,
  ClockIcon,
  CloseIcon,
  CoinIcon,
  ConveyorIcon,
  DemolishIcon,
  GiftBoxIcon,
  GiftsIcon,
  HammerIcon,
  HelpIcon,
  HopperIcon,
  Pastille,
  PauseIcon,
  PlayIcon,
  RawIcon,
  SorterIcon,
  SpeakerIcon,
  SprayIcon,
  ToyIcon,
  TrainIcon,
  WrapIcon,
  WrenchIcon,
} from './icons';

// ---------------------------------------------------------------------------
const MAT_TINT: Record<string, string> = { wood: '#8b5a2b', fabric: '#e8d5b0', tech: '#33cc66' };

function Plus() {
  return <span className="text-lg font-black leading-none text-[#8a5a2c]">+</span>;
}

function orderLabel(o: UIOrder) {
  const s = o.spec;
  return `${TOY_LABEL[s.type]}${s.color !== 'none' ? ' · ' + COLOR_LABEL[s.color] : ''}${s.wrapped ? ' · Emballé' : ''}`;
}

function OrderCard({ o }: { o: UIOrder }) {
  const ratio = Math.max(0, Math.min(1, o.time / o.duration));
  const color = ratio > 0.5 ? '#3fb950' : ratio > 0.25 ? '#f0a020' : '#e5383b';
  const urgent = ratio <= 0.25;
  return (
    <div className={`st-parchment st-card st-slide-in ${urgent ? 'st-urgent' : ''}`} title={orderLabel(o)}>
      <div className="flex h-[44px] items-center justify-center gap-0.5">
        <ToyIcon type={o.spec.type} size={38} />
        {o.spec.color !== 'none' && (
          <>
            <Plus />
            <Pastille color={o.spec.color} size={22} />
          </>
        )}
        {o.spec.wrapped && (
          <>
            <Plus />
            <GiftBoxIcon size={34} color={o.spec.color} />
          </>
        )}
      </div>
      <div className="mt-0.5 flex items-center justify-between px-1 text-[13px] font-black">
        <span className="flex items-center gap-1 text-[#2d7a2d]">
          +{o.reward}
          <CoinIcon size={15} />
        </span>
        <span style={{ color }}>{Math.ceil(o.time)}s</span>
      </div>
      <div className="st-timebar">
        <div className={urgent ? 'st-blink' : ''} style={{ width: `${ratio * 100}%`, background: color }} />
      </div>
      <div className="mt-1 truncate px-1 text-center text-[10px] font-bold uppercase tracking-wide text-[#8a5f2c]">{orderLabel(o)}</div>
    </div>
  );
}

function OrdersBar({ orders }: { orders: UIOrder[] }) {
  return (
    <div className="st-orders min-w-0 flex-1">
      <div className="mb-1 flex items-center gap-2 pl-1 text-xs font-black uppercase tracking-widest text-[#ffe9a8] [text-shadow:0_2px_4px_rgba(0,0,0,.7)]">
        <span>✉ Lettres des enfants</span>
        <span className="rounded-full bg-black/40 px-2 py-0.5 text-[11px]">
          {orders.length} / {TUNE.maxOrders}
        </span>
      </div>
      <div className="st-orders-row flex gap-2.5">
        {orders.map((o) => (
          <OrderCard key={o.id} o={o} />
        ))}
        {orders.length === 0 && (
          <div className="st-wood rounded-xl px-4 py-3 text-sm font-bold text-[#ffe9a8]/80">Le courrier arrive…</div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
function SpeedBtn({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: ReactNode; title: string }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-label={title} aria-pressed={active} className={`st-speed ${active ? 'st-speed-on' : ''}`}>
      {children}
    </button>
  );
}

function TopRight({ ui, game, onHelp }: { ui: UIState; game: Game; onHelp: () => void }) {
  const pct = Math.min(100, (ui.gifts / ui.target) * 100);
  const low = ui.timeLeft < 60;
  const cur = ui.paused ? 0 : ui.speed;
  return (
    <div className="st-topright pointer-events-auto w-[340px] shrink-0">
      <div className="st-wood p-3">
        <div className="mb-1.5 flex items-center justify-between text-[13px] font-black">
          <span className="flex items-center gap-1.5">
            <GiftsIcon size={20} /> Cadeaux : <span className="text-[#ffe066]">{ui.gifts}</span> / {ui.target}
          </span>
          <span className="text-[11px] font-bold text-[#ffe9a8]/70" title={`Nuit ${ui.night} · ${ui.nightName} · ${ui.difficultyName}`}>
            NUIT {ui.night} · {ui.difficultyName.toUpperCase()}
          </span>
        </div>
        <div className="st-gauge">
          <div style={{ width: `${pct}%` }} />
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div className={`st-chip ${low ? 'st-chip-alert' : ''}`} title="Horloge avant l'aube">
            <ClockIcon size={22} />
            <div className="leading-tight">
              <div className="text-[9px] font-bold uppercase tracking-wider opacity-70">Avant l'aube</div>
              <div className="font-mono text-xl font-black tabular-nums">{fmtClock(ui.timeLeft)}</div>
            </div>
          </div>
          <div className="st-chip" title="Solde d'or">
            <CoinIcon size={26} />
            <div className="leading-tight">
              <div className="text-[9px] font-bold uppercase tracking-wider opacity-70">Solde</div>
              <div className="text-xl font-black tabular-nums text-[#ffe066]">{Math.floor(ui.gold)} Or</div>
            </div>
          </div>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            <SpeedBtn active={cur === 0} onClick={() => (cur === 0 ? game.setSpeed(ui.speed) : game.setSpeed(0))} title="Pause / reprendre (Espace)">
              {cur === 0 ? <PlayIcon /> : <PauseIcon />}
            </SpeedBtn>
            {[1, 2, 3].map((n) => (
              <SpeedBtn key={n} active={cur === n} onClick={() => game.setSpeed(n)} title={`Vitesse ${n}x`}>
                {n}x
              </SpeedBtn>
            ))}
          </div>
          <div className="flex gap-1.5">
            <button type="button" className="st-speed" onClick={() => game.toggleMute()} title="Son (M)" aria-label={ui.muted ? "Activer le son" : "Couper le son"}>
              <SpeakerIcon muted={ui.muted} />
            </button>
            <button type="button" className="st-speed" onClick={onHelp} title="Aide" aria-label="Aide et commandes">
              <HelpIcon />
            </button>
          </div>
        </div>
      </div>
      {(ui.frenzy > 0 || ui.combo > 0) && (
        <div className="mt-2 flex justify-end gap-2">
          {ui.frenzy > 0 ? (
            <div className="st-frenzy-chip">
              ★ Frénésie de Noël · {Math.ceil(ui.frenzy)}s <span className="opacity-80">(+25 % lutins · +20 % or)</span>
            </div>
          ) : (
            <div className="st-wood flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-black">
              Combo
              {[0, 1, 2].map((i) => (
                <span key={i} className={`h-3 w-3 rounded-full border-2 border-[#ffe9a8] ${i < ui.combo ? 'bg-[#ffd23a]' : 'bg-transparent'}`} />
              ))}
              <span className="font-bold opacity-70">→ Frénésie</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
const DOCK: { id: ToolId; name: string }[] = [
  { id: 'conveyor', name: 'Tapis' },
  { id: 'spawner', name: 'Distributeur' },
  { id: 'workbench', name: 'Établi' },
  { id: 'painter', name: 'Cabine' },
  { id: 'wrapper', name: 'Emballeuse' },
  { id: 'sorter', name: 'Trieur' },
  { id: 'catapult', name: 'Catapulte' },
  { id: 'demolish', name: 'Démolir' },
];

function DockIcon({ id, ui }: { id: ToolId; ui: UIState }) {
  switch (id) {
    case 'conveyor':
      return <ConveyorIcon />;
    case 'spawner':
      return <HopperIcon tint={MAT_TINT[ui.spawnerVariant]} />;
    case 'workbench':
      return <HammerIcon />;
    case 'painter':
      return <SprayIcon tint={COLOR_CSS[ui.painterVariant]} />;
    case 'wrapper':
      return <WrapIcon />;
    case 'sorter':
      return <SorterIcon />;
    case 'catapult':
      return <CatapultIcon />;
    default:
      return <DemolishIcon />;
  }
}

function Dock({ ui, game }: { ui: UIState; game: Game }) {
  return (
    <div className="st-dockwrap pointer-events-auto absolute bottom-3 left-1/2">
      {/* variantes */}
      {(ui.tool === 'spawner' || ui.tool === 'painter') && (
        <div className="st-variants st-wood st-pop-in mx-auto mb-2 flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl px-3 py-2">
          <span className="mr-1 text-[11px] font-black uppercase tracking-wider text-[#ffe9a8]/80">
            {ui.tool === 'spawner' ? 'Matière' : 'Couleur'} <span className="opacity-60">(même touche = changer)</span>
          </span>
          {ui.tool === 'spawner'
            ? MAT_VARIANTS.map((v) => (
                <button key={v} onClick={() => game.setVariant('spawner', v)} className={`st-chipbtn ${ui.spawnerVariant === v ? 'st-chipbtn-on' : ''}`}>
                  <RawIcon size={24} material={v} /> {MAT_LABEL[v]}
                </button>
              ))
            : PAINT_VARIANTS.map((v) => (
                <button key={v} onClick={() => game.setVariant('painter', v)} className={`st-chipbtn ${ui.painterVariant === v ? 'st-chipbtn-on' : ''}`}>
                  <Pastille color={v} size={20} /> {COLOR_LABEL[v]}
                </button>
              ))}
        </div>
      )}
      {ui.hint && (
        <div className="st-hint st-parchment st-pop-in mx-auto mb-2 flex max-w-[640px] items-center gap-2 px-4 py-2 text-left text-[13px] font-extrabold leading-snug">
          <span className="shrink-0">
            <GiftBoxIcon size={28} />
          </span>
          <span>{ui.hint}</span>
        </div>
      )}
      <div className="st-wood flex items-end gap-1.5 px-2.5 pb-2 pt-2">
        <button className="st-orient" onClick={() => game.rotate()} title="Pivoter (R / clic droit)">
          <span className="text-[9px] font-bold uppercase tracking-wider opacity-70">Orient.</span>
          <span className="text-2xl font-black leading-none text-[#ffe066]">{DIR_ARROWS[ui.rotation]}</span>
          <span className="text-[9px] font-bold opacity-70">{DIR_NAMES[ui.rotation]}</span>
        </button>
        {DOCK.map((d, i) => {
          const active = ui.tool === d.id;
          const cost = d.id === 'demolish' ? null : COSTS[d.id as Kind];
          const afford = cost === null || ui.gold >= cost;
          return (
            <button
              key={d.id}
              onClick={() => game.selectTool(d.id)}
              className={`st-dock ${active ? 'st-dock-on' : ''} ${afford ? '' : 'st-dock-poor'}`}
              title={`${d.id === 'demolish' ? 'Démolition (X / Suppr) : remboursement 80 %' : KIND_LABEL[d.id as Kind]} [${i + 1}]`}
            >
              <span className="st-key">{i + 1}</span>
              <DockIcon id={d.id} ui={ui} />
              <span className="text-[10.5px] font-extrabold leading-none">{d.name}</span>
              <span className={`flex items-center gap-0.5 text-[11px] font-black leading-none ${afford ? 'text-[#ffe066]' : 'text-[#ff8a8a]'}`}>
                {cost === null ? (
                  <span className="text-[#9fe0a0]">+80 %</span>
                ) : (
                  <>
                    {cost}
                    <CoinIcon size={12} />
                  </>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
const MODES: { k: SorterConfig['mode']; label: string }[] = [
  { k: 'alt2', label: 'Alterner G / D' },
  { k: 'alt3', label: 'Alterner G / ↑ / D' },
  { k: 'filter', label: 'Filtre' },
];
const FILTERS: { k: FilterKey; label: string; dot?: Col }[] = [
  { k: 'red', label: 'Rouge', dot: 'red' },
  { k: 'blue', label: 'Bleu', dot: 'blue' },
  { k: 'green', label: 'Vert', dot: 'green' },
  { k: 'raw', label: 'Matière brute' },
  { k: 'train', label: 'Train' },
  { k: 'bear', label: 'Ours' },
  { k: 'console', label: 'Console' },
  { k: 'wrapped', label: 'Emballé' },
];
const OUTS: { k: OutRel; label: string }[] = [
  { k: 'left', label: '← Gauche' },
  { k: 'front', label: '↑ Droit' },
  { k: 'right', label: 'Droite →' },
];

function Seg<T extends string>({ value, options, onChange }: { value: T; options: { k: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex gap-1">
      {options.map((o) => (
        <button key={o.k} onClick={() => onChange(o.k)} className={`st-seg ${value === o.k ? 'st-seg-on' : ''}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function ContextPanel({ ui, game }: { ui: UIState; game: Game }) {
  const s = ui.selected;
  if (!s) return null;
  if (s.broken) {
    return (
      <div className="st-context st-wood st-pop-in pointer-events-auto absolute bottom-[128px] right-3 w-[290px] p-3">
        <div className="mb-1 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-black text-[#ff9a8a]">
            <span className="st-blink">⚠</span> {KIND_LABEL[s.kind]} en panne !
          </div>
          <button type="button" className="st-x" onClick={() => game.closePanel()} aria-label="Fermer le panneau">
            <CloseIcon />
          </button>
        </div>
        <p className="text-xs font-semibold leading-snug text-[#ffe9a8]/85">Surchauffe : la machine travaille à 25 % de sa vitesse. Cliquez dessus {TUNE.repairClicks} fois pour envoyer une réparation express.</p>
        <div className="my-2 flex justify-center gap-2">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`h-4 w-4 rounded-full border-2 border-[#ffe9a8] transition-colors ${i < s.repairClicks ? 'bg-[#4cff7a]' : 'bg-[#7a1d1d]'}`} />
          ))}
        </div>
        <button className="st-bigbtn st-bigbtn-green w-full" onClick={() => game.repairSelected()}>
          <WrenchIcon /> Réparer ({s.repairClicks} / {TUNE.repairClicks})
        </button>
      </div>
    );
  }
  if (s.kind === 'sorter') {
    const c = s.sort;
    return (
      <div className="st-context st-wood st-pop-in pointer-events-auto absolute bottom-[128px] right-3 w-[320px] p-3">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-black">
            <SorterIcon size={26} /> Trieur intelligent
          </div>
          <button type="button" className="st-x" onClick={() => game.closePanel()} aria-label="Fermer le panneau">
            <CloseIcon />
          </button>
        </div>
        <div className="mb-1 text-[10px] font-black uppercase tracking-wider text-[#ffe9a8]/70">Mode</div>
        <Seg value={c.mode} options={MODES} onChange={(k) => game.setSorter({ mode: k })} />
        {c.mode === 'filter' ? (
          <>
            <div className="mb-1 mt-2.5 text-[10px] font-black uppercase tracking-wider text-[#ffe9a8]/70">Objets à filtrer</div>
            <div className="flex flex-wrap gap-1">
              {FILTERS.map((f) => (
                <button key={f.k} onClick={() => game.setSorter({ filter: f.k })} className={`st-seg ${c.filter === f.k ? 'st-seg-on' : ''}`}>
                  {f.dot && <Pastille color={f.dot} size={14} />} {f.label}
                </button>
              ))}
            </div>
            <div className="mb-1 mt-2.5 text-[10px] font-black uppercase tracking-wider text-[#ffe9a8]/70">Les objets filtrés vont…</div>
            <Seg value={c.match} options={OUTS} onChange={(k) => game.setSorter({ match: k })} />
            <div className="mb-1 mt-2.5 text-[10px] font-black uppercase tracking-wider text-[#ffe9a8]/70">Tous les autres vont…</div>
            <Seg value={c.other} options={OUTS} onChange={(k) => game.setSorter({ other: k })} />
          </>
        ) : (
          <p className="mt-2 text-xs font-semibold leading-snug text-[#ffe9a8]/80">
            Les objets sont répartis tour à tour ({c.mode === 'alt2' ? 'gauche / droite' : 'gauche / tout droit / droite'}). Si une sortie est pleine, l'autre prend le relais.
          </p>
        )}
        <p className="mt-2 text-[11px] font-semibold text-[#ffe9a8]/55">Entrée par l'arrière · R pour pivoter le trieur</p>
      </div>
    );
  }
  return null;
}

// ---------------------------------------------------------------------------
function Controls() {
  const rows: [string, string][] = [
    ['Clic gauche + glisser', 'Tracer une ligne de tapis d’un seul geste'],
    ['R  ·  Clic droit', 'Pivoter de 90°'],
    ['X  ·  Suppr', 'Mode démolition (remboursement 80 %)'],
    ['1 à 8', 'Choisir un bâtiment (touche 2 / 4 de nouveau : changer de variante)'],
    ['Espace', 'Pause / reprise  ·  Échap : curseur'],
    ['Molette', 'Zoom fluide (0,6× à 1,8×)'],
    ['Clic molette  ·  Flèches', 'Déplacer la caméra'],
    ['Machine en panne', 'Cliquer 3 fois pour réparer'],
    ['Trieur', 'Cliquer pour régler alternance ou filtre'],
    ['Tactile', 'Touchez un bâtiment puis une case ; glissez pour tracer un tapis ; pincez pour zoomer, glissez le décor pour déplacer'],
  ];
  return (
    <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-left text-[13px]">
      {rows.map(([k, v]) => (
        <div key={k} className={`contents ${k === 'Tactile' ? 'st-control-touch' : 'st-control-key'}`}>
          <kbd className="st-kbd">{k}</kbd>
          <span className="self-center font-semibold text-[#4a2e17]">{v}</span>
        </div>
      ))}
    </div>
  );
}

function Intro({ ui, game, onSettings }: { ui: UIState; game: Game; onSettings: () => void }) {
  const selectedNight = NIGHTS.find((n) => n.id === ui.menuNight) ?? NIGHTS[0];
  const canResume = ui.resumeNight !== null && ui.resumeNight === ui.menuNight;
  return (
    <div className="st-intro pointer-events-auto absolute inset-0 flex items-start justify-center overflow-y-auto bg-[#050b1f]/55 p-4 backdrop-blur-[3px]">
      <div className="st-parchment st-pop-in my-auto w-[680px] max-w-full p-6 text-center">
        <div className="st-title">L’ATELIER DES LUTINS</div>
        <div className="mb-3 mt-1 text-sm font-black uppercase tracking-[0.25em] text-[#a8402c]">La Logistique de Noël</div>
        <div className="mb-2 text-[13px] font-black uppercase tracking-wider text-[#8a5f2c]">
          Nuit {selectedNight.id} · {selectedNight.name} · {selectedNight.subtitle}
        </div>
        <p className="mx-auto mb-3 max-w-[540px] text-[14px] font-semibold leading-snug text-[#4a2e17]">
          Il fait nuit au Pôle Nord. Construisez la chaîne de production la plus folle du monde : fabriquez, peignez, emballez et catapultez
          <b> {selectedNight.giftTarget} cadeaux </b> dans la hotte avant l’aube ({fmtClock(selectedNight.nightLength)}). Gare aux pannes, aux
          bourrages et au courant d’air glacial !
        </p>
        <div className="st-campaign" role="group" aria-label="Campagne de Noël">
          {NIGHTS.map((n) => {
            const locked = n.id > ui.unlocked;
            const done = ui.completed.includes(n.id);
            const stars = ui.bestStars[n.id - 1] ?? 0;
            const selected = ui.menuNight === n.id;
            return (
              <button
                key={n.id}
                type="button"
                className={`st-night ${selected ? 'st-night-on' : ''}`}
                disabled={locked}
                aria-pressed={selected}
                onClick={() => game.selectNight(n.id)}
              >
                <span className="st-night-no">Nuit {n.id}</span>
                <span className="st-night-name">{n.name}</span>
                <span className="st-night-meta">{locked ? 'Verrouillée' : `${n.giftTarget} cadeaux · ${fmtClock(n.nightLength)}`}</span>
                <span className="st-night-stars" aria-hidden="true">
                  {done ? (stars > 0 ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '✓') : locked ? '🔒' : '·'}
                </span>
              </button>
            );
          })}
        </div>
        <div className="st-diff" role="group" aria-label="Difficulté">
          <span className="st-diff-title">Difficulté</span>
          <div className="st-diff-row">
            {DIFFICULTY_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                className={`st-diff-btn ${ui.difficulty === id ? 'st-diff-on' : ''}`}
                data-diff={id}
                aria-pressed={ui.difficulty === id}
                title={DIFFICULTIES[id].desc}
                onClick={() => game.selectDifficulty(id)}
              >
                {DIFFICULTIES[id].name}
              </button>
            ))}
          </div>
          <p className="st-diff-desc">{ui.difficultyDesc}</p>
        </div>
        <div className="mb-3 rounded-xl bg-[#00000010] p-3">
          <Controls />
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          {canResume && (
            <button type="button" className="st-bigbtn st-bigbtn-green" onClick={() => game.resumeNight()}>
              <PlayIcon size={20} /> Reprendre la nuit {ui.resumeNight}
            </button>
          )}
          <button type="button" className="st-bigbtn st-bigbtn-red" onClick={() => game.startNight(ui.menuNight)}>
            <PlayIcon size={20} /> Commencer la nuit
          </button>
          <button type="button" className="st-textbtn st-settings-open" onClick={onSettings} aria-label="Réglages">
            ⚙ Réglages
          </button>
        </div>
        <div className="mt-2 text-[11px] font-bold text-[#8a5f2c]">
          Un atelier est déjà en marche : ajoutez une Cabine de Peinture rouge et une Emballeuse pour la première commande.
        </div>
        <p className="st-credits">Jeu imaginé et dirigé par Geoffroy Streit (Hylst), avec l’aide d’une IA. Graphismes générés par IA, sons synthétisés en Web Audio.</p>
      </div>
    </div>
  );
}

function Settings({ ui, game, onClose }: { ui: UIState; game: Game; onClose: () => void }) {
  useEffect(() => {
    game.setUiModal(true);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      game.setUiModal(false);
    };
  }, [game, onClose]);
  const qualityOrder: Array<{ id: UIState['quality']; label: string }> = [
    { id: 'auto', label: 'Auto' },
    { id: 'low', label: 'Basse' },
    { id: 'high', label: 'Haute' },
  ];
  return (
    <div className="st-settings modal pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-[#050b1f]/55 p-4" onClick={onClose}>
      <div
        className="st-settings-modal st-parchment st-pop-in max-h-full w-[430px] max-w-full overflow-y-auto p-5"
        role="dialog"
        aria-modal="true"
        aria-labelledby="st-settings-heading"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <div id="st-settings-heading" className="text-lg font-black">Réglages</div>
          <button type="button" className="st-x st-x-dark" id="st-settings-close" onClick={onClose} aria-label="Fermer les réglages">
            <CloseIcon />
          </button>
        </div>
        <label className="st-setting" htmlFor="st-music-volume">
          <span className="st-setting-label">Musique</span>
          <input
            id="st-music-volume"
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(ui.music * 100)}
            onChange={(e) => game.setMusicVolume(Number(e.target.value) / 100)}
          />
          <output id="st-music-out" htmlFor="st-music-volume">{Math.round(ui.music * 100)} %</output>
        </label>
        <label className="st-setting" htmlFor="st-sfx-volume">
          <span className="st-setting-label">Effets</span>
          <input
            id="st-sfx-volume"
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(ui.sfx * 100)}
            onChange={(e) => game.setSfxVolume(Number(e.target.value) / 100)}
          />
          <output id="st-sfx-out" htmlFor="st-sfx-volume">{Math.round(ui.sfx * 100)} %</output>
        </label>
        <div className="st-setting-col">
          <span className="st-setting-label" id="st-quality-label">Qualité graphique</span>
          <div className="flex flex-wrap gap-2" role="group" aria-labelledby="st-quality-label">
            {qualityOrder.map((q) => (
              <button
                key={q.id}
                type="button"
                className={`st-seg st-qbtn ${ui.quality === q.id ? 'st-seg-on' : ''}`}
                data-quality={q.id}
                aria-pressed={ui.quality === q.id}
                onClick={() => game.setQuality(q.id)}
              >
                {q.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11px] font-bold text-[#8a5f2c]">Auto choisit Basse en économie de données ou sur appareil modeste.</p>
        </div>
        <button type="button" className="st-bigbtn st-bigbtn-green mx-auto mt-4" onClick={onClose}>
          Compris !
        </button>
      </div>
    </div>
  );
}

function Help({ onClose, onSettings }: { onClose: () => void; onSettings: () => void }) {
  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-[#050b1f]/50 p-4" onClick={onClose}>
      <div className="st-parchment st-pop-in max-h-full w-[560px] max-w-full overflow-auto p-5" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <div className="text-lg font-black">Commandes & astuces</div>
          <button type="button" className="st-x st-x-dark" onClick={onClose} aria-label="Fermer l'aide">
            <CloseIcon />
          </button>
        </div>
        <Controls />
        <ul className="mt-3 list-disc space-y-1 pl-5 text-[12.5px] font-semibold text-[#4a2e17]">
          <li>Bois → Train · Tissu → Ours · Électronique → Console (Établi).</li>
          <li>L’Emballeuse se bloque 4 s si le jouet n’est pas peint !</li>
          <li>La Catapulte doit viser l’Est (→) pour atteindre le traîneau.</li>
          <li>3 commandes d’affilée sans échec = Frénésie de Noël.</li>
        </ul>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          <button type="button" className="st-bigbtn st-bigbtn-green" onClick={onClose}>
            Compris !
          </button>
          <button
            type="button"
            className="st-textbtn st-settings-open"
            onClick={() => {
              onClose();
              onSettings();
            }}
          >
            ⚙ Réglages
          </button>
        </div>
      </div>
    </div>
  );
}

function EndScreen({ ui, game }: { ui: UIState; game: Game }) {
  const won = ui.phase === 'won';
  const stars = ui.nightResult?.stars ?? 0;
  const nextNight = NIGHTS.find((n) => n.id === ui.night + 1);
  const showNext = won && ui.hasNextNight && !!nextNight;
  const subtitle = won
    ? ui.campaignComplete
      ? 'La hotte est pleine : le traîneau s’envole dans le ciel étoilé. La campagne de Noël est terminée, tout le Pôle Nord vous salue !'
      : showNext
        ? `La hotte est pleine : le traîneau s’envole dans le ciel étoilé. La nuit suivante vous attend : ${nextNight!.name}.`
        : 'La hotte est pleine : le traîneau s’envole dans le ciel étoilé. Tous les enfants auront leurs cadeaux !'
    : `Il manquait ${ui.target - ui.gifts} cadeaux. Le traîneau n’a pas pu partir à temps…`;
  return (
    <div className="st-end pointer-events-auto absolute inset-0 flex items-start justify-center overflow-y-auto bg-[#050b1f]/60 p-4 backdrop-blur-[2px]">
      <div className="st-parchment st-pop-in my-auto w-[540px] max-w-full p-6 text-center">
        <div className="flex items-center justify-center gap-1">
          {won ? (
            <>
              <TrainIcon size={56} color="red" />
              <BearIcon size={56} color="blue" />
              <GiftBoxIcon size={56} color="green" />
            </>
          ) : (
            <ClockIcon size={56} />
          )}
        </div>
        <div className="st-title mt-2 !text-4xl">{won ? 'Mission accomplie !' : 'L’aube se lève…'}</div>
        <div className="mt-1 text-[11px] font-black uppercase tracking-wider text-[#8a5f2c]">
          Nuit {ui.night} · {ui.nightName} · {ui.difficultyName}
        </div>
        {won && (
          <div className="mt-1 text-2xl font-black tracking-[0.2em] text-[#b8860b]" role="img" aria-label={`${stars} étoile${stars > 1 ? 's' : ''} sur 3`}>
            {'★'.repeat(stars)}
            <span className="opacity-35">{'★'.repeat(Math.max(0, 3 - stars))}</span>
          </div>
        )}
        <p className="mx-auto mb-4 mt-2 max-w-[420px] text-sm font-semibold text-[#4a2e17]">{subtitle}</p>
        <div className="mb-4 grid grid-cols-3 gap-2 text-[12px] font-bold">
          {[
            ['Cadeaux', `${ui.gifts} / ${ui.target}`],
            ['Commandes livrées', ui.stats.delivered],
            ['Commandes ratées', ui.stats.failed],
            ['Mauvais cadeaux', ui.stats.wrong],
            ['Meilleur combo', ui.stats.bestCombo],
            ['Or final', `${Math.floor(ui.gold)}`],
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-lg bg-[#00000012] p-2">
              <div className="text-[10px] uppercase tracking-wider text-[#8a5f2c]">{k}</div>
              <div className="text-lg font-black text-[#4a2e17]">{v}</div>
            </div>
          ))}
        </div>
        <div className="flex flex-col items-center gap-2">
          {showNext ? (
            <button type="button" className="st-bigbtn st-bigbtn-red" onClick={() => game.nextNight()}>
              <PlayIcon size={20} /> Nuit suivante : {nextNight!.name}
            </button>
          ) : (
            <button type="button" className="st-bigbtn st-bigbtn-red" onClick={() => game.restart()}>
              Rejouer une nuit
            </button>
          )}
          {showNext && (
            <button type="button" className="st-bigbtn st-bigbtn-green" onClick={() => game.restart()}>
              Rejouer une nuit
            </button>
          )}
          <button type="button" className="st-textbtn" onClick={() => game.returnToMenu()}>
            Retour au menu
          </button>
        </div>
        <p className="st-credits">Geoffroy Streit (Hylst), avec l’aide d’une IA. Graphismes générés par IA, sons synthétisés en Web Audio.</p>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
export function Hud({ game, ui }: { game: Game; ui: UIState }) {
  const [help, setHelp] = useState(false);
  const [settings, setSettings] = useState(false);
  const playing = ui.phase === 'playing';
  return (
    <div className="pointer-events-none absolute inset-0 select-none overflow-hidden">
      {ui.chill > 0 && <div className="st-chill" />}
      {ui.frenzy > 0 && <div className="st-frenzy" />}
      {ui.phase !== 'intro' && (
        <div className="st-topbar pointer-events-none absolute inset-x-3 top-3 flex items-start justify-between gap-3">
          <OrdersBar orders={ui.orders} />
          <TopRight ui={ui} game={game} onHelp={() => setHelp(true)} />
        </div>
      )}
      {ui.banner && playing && (
        <div className="st-bannerwrap absolute left-1/2 top-[150px] -translate-x-1/2">
          <div key={ui.banner.id} className={`st-banner st-banner-${ui.banner.kind}`}>
            {ui.banner.text}
          </div>
        </div>
      )}
      {ui.phase !== 'intro' && <Dock ui={ui} game={game} />}
      {playing && <ContextPanel ui={ui} game={game} />}
      {ui.paused && playing && (
        <div className="absolute left-1/2 top-[56%] -translate-x-1/2 rounded-2xl bg-black/55 px-6 py-3 text-center text-white backdrop-blur-sm">
          <div className="text-2xl font-black tracking-[0.3em]">PAUSE</div>
          <div className="text-xs font-semibold opacity-80">Espace pour reprendre : vous pouvez construire pendant la pause</div>
        </div>
      )}
      {ui.phase === 'intro' && <Intro ui={ui} game={game} onSettings={() => setSettings(true)} />}
      {help && <Help onClose={() => setHelp(false)} onSettings={() => setSettings(true)} />}
      {settings && <Settings ui={ui} game={game} onClose={() => setSettings(false)} />}
      {(ui.phase === 'won' || ui.phase === 'lost') && <EndScreen ui={ui} game={game} />}
    </div>
  );
}
