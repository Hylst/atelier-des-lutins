import type { SVGProps } from 'react';
import type { Col, ToyType } from '../game/constants';
import { COLOR_CSS } from '../game/constants';

type P = SVGProps<SVGSVGElement> & { size?: number };
const base = (size = 28): SVGProps<SVGSVGElement> => ({ width: size, height: size, viewBox: '0 0 48 48', fill: 'none' });

/** Couleur d'un jouet peint (ou teinte naturelle) */
const paint = (c: Col, natural: string) => (c === 'none' ? natural : COLOR_CSS[c]);

export function TrainIcon({ size, color = 'none', ...r }: P & { color?: Col }) {
  const body = paint(color, '#c8a06a');
  return (
    <svg {...base(size)} {...r}>
      <rect x="6" y="30" width="36" height="5" rx="2" fill="#3b424b" />
      <rect x="9" y="19" width="19" height="12" rx="6" fill={body} stroke="#00000033" strokeWidth="1.5" />
      <rect x="27" y="14" width="12" height="17" rx="2.5" fill={body} stroke="#00000033" strokeWidth="1.5" />
      <rect x="25" y="11" width="16" height="4" rx="1.5" fill="#3b424b" />
      <rect x="13" y="11" width="5" height="9" rx="1.5" fill="#15171b" />
      <rect x="11.5" y="9" width="8" height="3" rx="1.5" fill="#15171b" />
      <rect x="31" y="19" width="5" height="5" rx="1" fill="#bfe3ff" />
      <circle cx="10" cy="26" r="2" fill="#ffe08a" />
      {[14, 22, 32].map((x) => (
        <g key={x}>
          <circle cx={x} cy="36" r="4.2" fill="#15171b" />
          <circle cx={x} cy="36" r="1.6" fill="#e9b824" />
        </g>
      ))}
    </svg>
  );
}

export function BearIcon({ size, color = 'none', ...r }: P & { color?: Col }) {
  const fur = paint(color, '#c08a52');
  const light = color === 'none' ? '#e8cfa8' : paint(color, '#e8cfa8');
  return (
    <svg {...base(size)} {...r}>
      <ellipse cx="24" cy="33" rx="12" ry="11" fill={fur} stroke="#00000030" strokeWidth="1.5" />
      <ellipse cx="24" cy="35" rx="6.5" ry="6.5" fill={light} opacity={0.9} />
      <circle cx="12" cy="22" r="4.5" fill={fur} stroke="#00000030" strokeWidth="1.5" />
      <circle cx="36" cy="22" r="4.5" fill={fur} stroke="#00000030" strokeWidth="1.5" />
      <circle cx="24" cy="21" r="10" fill={fur} stroke="#00000030" strokeWidth="1.5" />
      <ellipse cx="24" cy="25" rx="5" ry="4" fill={light} />
      <circle cx="24" cy="23.5" r="1.7" fill="#15171b" />
      <circle cx="20" cy="18.5" r="1.4" fill="#15171b" />
      <circle cx="28" cy="18.5" r="1.4" fill="#15171b" />
      <path d="M17 31 Q24 36 31 31" stroke="#d9302f" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function ConsoleIcon({ size, color = 'none', ...r }: P & { color?: Col }) {
  const shell = paint(color, '#dcdfe4');
  return (
    <svg {...base(size)} {...r}>
      <rect x="4" y="12" width="40" height="25" rx="7" fill={shell} stroke="#00000040" strokeWidth="1.8" />
      <rect x="13" y="16" width="22" height="16" rx="2.5" fill="#15171b" />
      <rect x="15" y="18" width="18" height="12" rx="1.5" fill="#3aa0ff" />
      <path d="M17 22h6M17 25h9" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity={0.8} />
      <path d="M7.5 24h5M10 21.5v5" stroke="#3b424b" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="38" cy="22" r="1.9" fill="#d9302f" />
      <circle cx="35.5" cy="27" r="1.9" fill="#ffd23a" />
      <circle cx="40.5" cy="27" r="1.9" fill="#38c76a" />
    </svg>
  );
}

export function RawIcon({ size, material = 'wood', ...r }: P & { material?: 'wood' | 'fabric' | 'tech' }) {
  return (
    <svg {...base(size)} {...r}>
      {material === 'wood' && (
        <g>
          <rect x="6" y="14" width="32" height="20" rx="4" fill="#7a4a24" />
          <ellipse cx="38" cy="24" rx="5" ry="10" fill="#d8b27a" stroke="#7a4a24" strokeWidth="1.5" />
          <ellipse cx="38" cy="24" rx="2.4" ry="5" fill="none" stroke="#a97d46" strokeWidth="1.3" />
        </g>
      )}
      {material === 'fabric' && (
        <g>
          <circle cx="24" cy="24" r="14" fill="#e9d8b4" stroke="#c9aa72" strokeWidth="1.5" />
          <path d="M11 20c8 5 18 5 26 0M10 28c9 5 19 5 28 0M18 11c-3 9-3 17 0 26" stroke="#c9aa72" strokeWidth="2" fill="none" />
        </g>
      )}
      {material === 'tech' && (
        <g>
          <rect x="6" y="12" width="36" height="24" rx="3" fill="#16a34a" />
          <rect x="12" y="17" width="10" height="10" rx="1.5" fill="#15171b" />
          <rect x="26" y="26" width="8" height="5" rx="1" fill="#15171b" />
          <path d="M24 17h12M30 21h6" stroke="#b6ffcf" strokeWidth="1.6" />
          <circle cx="36" cy="16" r="2" fill="#66e0ff" />
        </g>
      )}
    </svg>
  );
}

export function ToyIcon({ type, color = 'none', size = 36 }: { type: ToyType; color?: Col; size?: number }) {
  if (type === 'train') return <TrainIcon size={size} color={color} />;
  if (type === 'bear') return <BearIcon size={size} color={color} />;
  if (type === 'console') return <ConsoleIcon size={size} color={color} />;
  return <RawIcon size={size} />;
}

export function GiftBoxIcon({ size = 30, color = 'red' }: { size?: number; color?: Col }) {
  const c = paint(color === 'none' ? 'red' : color, '#d9302f');
  return (
    <svg {...base(size)}>
      <defs>
        <pattern id={`stripe-${color}`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="8" fill="#ffffff55" />
        </pattern>
      </defs>
      <rect x="8" y="19" width="32" height="22" rx="3" fill={c} stroke="#00000030" strokeWidth="1.5" />
      <rect x="8" y="19" width="32" height="22" rx="3" fill={`url(#stripe-${color})`} />
      <rect x="21" y="19" width="6" height="22" fill="#f5c542" />
      <rect x="6" y="14" width="36" height="8" rx="2.5" fill={c} stroke="#00000030" strokeWidth="1.5" />
      <rect x="21" y="14" width="6" height="8" fill="#f5c542" />
      <path d="M24 14c-3-9-12-8-10-3 1.5 3 6 3 10 3zM24 14c3-9 12-8 10-3-1.5 3-6 3-10 3z" fill="#f5c542" stroke="#b8860b" strokeWidth="1.2" />
      <circle cx="24" cy="14" r="2.4" fill="#e9b824" stroke="#b8860b" strokeWidth="1" />
    </svg>
  );
}

export function Pastille({ color, size = 22 }: { color: Col; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" fill={color === 'none' ? '#ccc' : COLOR_CSS[color]} stroke="#ffffffcc" strokeWidth="2.2" />
      <circle cx="12" cy="12" r="10" fill="none" stroke="#00000033" strokeWidth="1" />
      <ellipse cx="8.5" cy="8.5" rx="3" ry="2" fill="#ffffff66" transform="rotate(-35 8.5 8.5)" />
    </svg>
  );
}

// ------------------------------------------------------------------ dock
export function ConveyorIcon({ size = 34, ...r }: P) {
  return (
    <svg {...base(size)} {...r}>
      <rect x="3" y="18" width="42" height="14" rx="5" fill="#5b3a22" />
      <rect x="6" y="21" width="36" height="8" rx="3" fill="#3c4753" />
      <path d="M13 28l4-5 4 5M23 28l4-5 4 5M33 28l4-5 4 5" transform="translate(-4 0)" stroke="#f2c76a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="5" y="17" width="38" height="3" rx="1.5" fill="#a7b1bd" />
      <circle cx="10" cy="36" r="2.6" fill="#3b424b" />
      <circle cx="38" cy="36" r="2.6" fill="#3b424b" />
    </svg>
  );
}
export function HopperIcon({ size = 34, tint = '#8b5a2b', ...r }: P & { tint?: string }) {
  return (
    <svg {...base(size)} {...r}>
      <rect x="9" y="30" width="30" height="11" rx="3" fill="#69727d" />
      <path d="M7 8h34l-9 22H16z" fill="#a7b1bd" stroke="#4a525c" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M10.5 15h27l-3.6 9H14.1z" fill={tint} opacity={0.9} />
      <rect x="19" y="36" width="10" height="5" rx="1.5" fill="#3b424b" />
      <circle cx="38" cy="35" r="3" fill="#ff4b3b" stroke="#fff" strokeWidth="1" />
    </svg>
  );
}
export function HammerIcon({ size = 34, ...r }: P) {
  return (
    <svg {...base(size)} {...r}>
      <rect x="5" y="31" width="38" height="5" rx="2" fill="#c79a62" />
      <rect x="9" y="36" width="4" height="8" fill="#8b5a33" />
      <rect x="35" y="36" width="4" height="8" fill="#8b5a33" />
      <rect x="21" y="9" width="5" height="26" rx="2" transform="rotate(35 23 22)" fill="#8b5a33" />
      <rect x="10" y="7" width="20" height="9" rx="2.5" transform="rotate(35 20 11)" fill="#a7b1bd" stroke="#4a525c" strokeWidth="1.5" />
      <path d="M34 11l2-4M38 15l4-2M31 7l-1-4" stroke="#f5c542" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
export function SprayIcon({ size = 34, tint = '#d9302f', ...r }: P & { tint?: string }) {
  return (
    <svg {...base(size)} {...r}>
      <rect x="6" y="6" width="5" height="36" rx="2" fill="#69727d" />
      <rect x="37" y="6" width="5" height="36" rx="2" fill="#69727d" />
      <rect x="4" y="5" width="40" height="9" rx="3" fill="#3b424b" />
      <rect x="4" y="12" width="40" height="3" fill={tint} />
      {[15, 24, 33].map((x) => (
        <g key={x}>
          <path d={`M${x - 2} 15h4l-2 5z`} fill="#555b63" />
          <path d={`M${x} 22v14M${x - 3} 24l-2 10M${x + 3} 24l2 10`} stroke={tint} strokeWidth="2" strokeLinecap="round" opacity={0.75} />
        </g>
      ))}
      <rect x="5" y="40" width="38" height="4" rx="2" fill="#3c4753" />
    </svg>
  );
}
export function WrapIcon({ size = 34, ...r }: P) {
  return (
    <svg {...base(size)} {...r}>
      <rect x="6" y="5" width="36" height="9" rx="2.5" fill="#3b424b" />
      <rect x="21" y="13" width="6" height="11" fill="#a7b1bd" />
      <rect x="12" y="23" width="24" height="5" rx="2" fill="#d9302f" />
      <rect x="9" y="30" width="30" height="12" rx="2.5" fill="#d9302f" stroke="#00000033" strokeWidth="1.3" />
      <rect x="22" y="30" width="4" height="12" fill="#f5c542" />
      <path d="M24 30c-2-5-8-5-6-2 1 2 4 2 6 2zM24 30c2-5 8-5 6-2-1 2-4 2-6 2z" fill="#f5c542" stroke="#b8860b" strokeWidth="1" />
    </svg>
  );
}
export function SorterIcon({ size = 34, ...r }: P) {
  return (
    <svg {...base(size)} {...r}>
      <rect x="4" y="4" width="40" height="40" rx="8" fill="#5b3a22" />
      <circle cx="24" cy="26" r="13" fill="#3b424b" />
      <path d="M24 38V26M24 26L11 13M24 26l13-13" stroke="#f5c542" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M8 18l1-8 8 1M40 18l-1-8-8 1" stroke="#f5c542" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="26" r="4" fill="#6aa8ff" stroke="#fff" strokeWidth="1.2" />
    </svg>
  );
}
export function CatapultIcon({ size = 34, ...r }: P) {
  return (
    <svg {...base(size)} {...r}>
      <rect x="4" y="38" width="40" height="6" rx="2" fill="#8b5a33" />
      <path d="M14 38l6-16M34 38l-6-16" stroke="#c79a62" strokeWidth="4.5" strokeLinecap="round" />
      <path d="M8 14l30 14" stroke="#c79a62" strokeWidth="4.5" strokeLinecap="round" />
      <rect x="32" y="26" width="10" height="10" rx="2" fill="#8a8f98" stroke="#4a525c" strokeWidth="1.5" />
      <path d="M4 12h10v7a5 5 0 0 1-10 0z" fill="#8b5a33" stroke="#5b3a22" strokeWidth="1.5" />
      <circle cx="9" cy="8" r="3.4" fill="#f5c542" />
      <path d="M16 8c4-5 9-6 14-4" stroke="#fff" strokeDasharray="2 3" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
export function DemolishIcon({ size = 34, ...r }: P) {
  return (
    <svg {...base(size)} {...r}>
      <path d="M12 16h24l-2 25a3 3 0 0 1-3 3H17a3 3 0 0 1-3-3z" fill="#a7b1bd" stroke="#4a525c" strokeWidth="1.6" />
      <rect x="9" y="10" width="30" height="5" rx="2" fill="#69727d" />
      <rect x="19" y="6" width="10" height="5" rx="2" fill="#69727d" />
      <path d="M19 21v16M24 21v16M29 21v16" stroke="#4a525c" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

// --------------------------------------------------------------- HUD
export function CoinIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <circle cx="12" cy="12" r="10" fill="#f5c542" stroke="#b8860b" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="6.6" fill="none" stroke="#b8860b" strokeWidth="1.2" opacity={0.7} />
      <path d="M12 7.5v9M9.5 10c0-1.6 5 -1.6 5 0s-5 2.2-5 4 5 1.6 5 0" stroke="#8a5a00" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  );
}
export function ClockIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4a6.8 6.8 0 0 0 10.5 10.5z" fill="#ffe9a8" stroke="#e9b824" strokeWidth="1.5" strokeLinejoin="round" />
      <circle cx="17.5" cy="5" r="1" fill="#fff" />
      <circle cx="20.5" cy="9" r="0.8" fill="#fff" />
    </svg>
  );
}
export function GiftsIcon({ size = 20 }: { size?: number }) {
  return <GiftBoxIcon size={size} color="red" />;
}
export function PauseIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <rect x="5" y="4" width="5" height="16" rx="1.5" />
      <rect x="14" y="4" width="5" height="16" rx="1.5" />
    </svg>
  );
}
export function PlayIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M7 4.5v15a1 1 0 0 0 1.5.9l12-7.5a1 1 0 0 0 0-1.8l-12-7.5A1 1 0 0 0 7 4.5z" />
    </svg>
  );
}
export function SpeakerIcon({ size = 18, muted = false }: { size?: number; muted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 5 6 9H3v6h3l5 4z" fill="currentColor" />
      {muted ? <path d="m16 9 6 6m0-6-6 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
    </svg>
  );
}
export function HelpIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
      <circle cx="12" cy="12" r="9.5" />
      <path d="M9.2 9.3a2.9 2.9 0 1 1 4.4 2.5c-1 .6-1.6 1.2-1.6 2.4M12 17.3v.2" />
    </svg>
  );
}
export function WrenchIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14.7 6.3a4 4 0 0 0 5 5L21 12.6 12.6 21a2.1 2.1 0 0 1-3-3L18 9.6" transform="translate(-3 -2)" />
      <path d="M14.5 5.5l3-3 3 3-3 3z" transform="translate(-6 -1.5) scale(0.9)" fill="currentColor" />
    </svg>
  );
}
export function CloseIcon({ size = 14 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
      <path d="M5 5l14 14M19 5L5 19" />
    </svg>
  );
}
