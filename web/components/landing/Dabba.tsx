/*
 * A masala dabba seen from above: the round steel spice tin every Indian
 * kitchen keeps by the stove, with seven katoris of spice. Drawn, not
 * photographed, so it stays sharp at any size. Light falls from the top left.
 *
 * Seeds and flecks are placed by a seeded generator, so the server and the
 * browser draw the same picture and hydration never disagrees.
 */

type Spice = {
  name: string;
  light: string;
  base: string;
  dark: string;
  texture: "powder" | "cumin" | "mustard" | "salt";
};

const SPICES: Spice[] = [
  { name: "chili", light: "#d75b36", base: "#b23a1c", dark: "#7a2310", texture: "powder" },
  { name: "haldi", light: "#f5c453", base: "#e09f1b", dark: "#a8700a", texture: "powder" },
  { name: "jeera", light: "#a98258", base: "#8a6237", dark: "#5e3f20", texture: "cumin" },
  { name: "dhania", light: "#d2b07c", base: "#b38b55", dark: "#80602f", texture: "powder" },
  { name: "namak", light: "#ffffff", base: "#f1ece3", dark: "#cfc6b7", texture: "salt" },
  { name: "rai", light: "#5c3c26", base: "#3b2618", dark: "#1f130b", texture: "mustard" },
  { name: "garam", light: "#94623f", base: "#6e4428", dark: "#432714", texture: "powder" },
];

const C = 260;
const RING = 142;
const BOWL = 66;

/** Bowl centres: one in the middle, six around it. */
const BOWLS = SPICES.map((spice, index) => {
  if (index === 0) return { spice, x: C, y: C };
  const angle = ((index - 1) * 60 - 90) * (Math.PI / 180);
  return { spice, x: C + RING * Math.cos(angle), y: C + RING * Math.sin(angle) };
});

function seeded(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

type Speck = { x: number; y: number; r: number; a: number; tone: number };

/** Points scattered over a disc, denser towards the middle of the mound. */
function scatter(count: number, radius: number, seed: number): Speck[] {
  const rand = seeded(seed);
  return Array.from({ length: count }, () => {
    const t = Math.sqrt(rand()) * radius;
    const angle = rand() * Math.PI * 2;
    return {
      x: +(t * Math.cos(angle)).toFixed(1),
      y: +(t * Math.sin(angle)).toFixed(1),
      r: +(0.75 + rand() * 0.5).toFixed(2),
      a: Math.round(rand() * 180),
      tone: rand(),
    };
  });
}

function Texture({ spice, x, y, index }: { spice: Spice; x: number; y: number; index: number }) {
  const r = BOWL - 14;
  if (spice.texture === "cumin") {
    return (
      <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
        {scatter(120, r - 3, 11 + index).map((s, i) => (
          <ellipse
            key={i}
            cx={s.x}
            cy={s.y}
            rx={3.4 * s.r}
            ry={1.15 * s.r}
            transform={`rotate(${s.a} ${s.x} ${s.y})`}
            fill={s.tone > 0.66 ? "#b08a5c" : s.tone > 0.33 ? "#6f4c2a" : "#8f6a40"}
            stroke="#3d2814"
            strokeOpacity="0.35"
            strokeWidth="0.4"
          />
        ))}
      </g>
    );
  }
  if (spice.texture === "mustard") {
    return (
      <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
        {scatter(230, r - 2, 29 + index).map((s, i) => (
          <g key={i}>
            <circle cx={s.x} cy={s.y} r={1.9 * s.r} fill={s.tone > 0.5 ? "#4a2f1d" : "#2c1b10"} />
            <circle cx={s.x - 0.6} cy={s.y - 0.7} r={0.55 * s.r} fill="#a07a5a" opacity="0.55" />
          </g>
        ))}
      </g>
    );
  }
  if (spice.texture === "salt") {
    return (
      <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
        {scatter(150, r - 2, 47 + index).map((s, i) => (
          <rect
            key={i}
            x={s.x}
            y={s.y}
            width={2.2 * s.r}
            height={2.2 * s.r}
            transform={`rotate(${s.a} ${s.x} ${s.y})`}
            fill={s.tone > 0.5 ? "#ffffff" : "#d8d0c3"}
            opacity={0.85}
          />
        ))}
      </g>
    );
  }
  return (
    <g transform={`translate(${x.toFixed(1)} ${y.toFixed(1)})`}>
      {scatter(46, r - 4, 61 + index).map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={0.9 * s.r} fill={s.tone > 0.5 ? spice.dark : spice.light} opacity="0.7" />
      ))}
    </g>
  );
}

export function Dabba({ id, className }: { id: string; className?: string }) {
  const p = `dabba-${id}`;

  return (
    <svg className={className} viewBox="0 0 520 520" aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id={`${p}-tin`} cx="38%" cy="32%" r="78%">
          <stop offset="0" stopColor="#f6f4f0" />
          <stop offset="0.55" stopColor="#d9d5ce" />
          <stop offset="1" stopColor="#a9a39a" />
        </radialGradient>
        <linearGradient id={`${p}-rim`} x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.45" stopColor="#c8c3bb" />
          <stop offset="1" stopColor="#7f7970" />
        </linearGradient>
        <radialGradient id={`${p}-floor`} cx="42%" cy="36%" r="75%">
          <stop offset="0" stopColor="#e7e3dd" />
          <stop offset="1" stopColor="#b7b0a6" />
        </radialGradient>
        <linearGradient id={`${p}-katori`} x1="0.2" y1="0.1" x2="0.8" y2="0.95">
          <stop offset="0" stopColor="#fbfaf8" />
          <stop offset="0.5" stopColor="#cfcac2" />
          <stop offset="1" stopColor="#8d877e" />
        </linearGradient>
        <linearGradient id={`${p}-wall`} x1="0.8" y1="0.9" x2="0.2" y2="0.1">
          <stop offset="0" stopColor="#f2efea" />
          <stop offset="1" stopColor="#9c968d" />
        </linearGradient>
        {SPICES.map((spice) => (
          <radialGradient key={spice.name} id={`${p}-${spice.name}`} cx="40%" cy="36%" r="70%">
            <stop offset="0" stopColor={spice.light} />
            <stop offset="0.55" stopColor={spice.base} />
            <stop offset="1" stopColor={spice.dark} />
          </radialGradient>
        ))}
        <filter id={`${p}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
        <filter id={`${p}-bowlshadow`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="3.5" />
        </filter>
        <filter id={`${p}-grain`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="1.15" numOctaves="2" seed="7" result="noise" />
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 2.4 -1.05"
            result="specks"
          />
          <feComposite in="specks" in2="SourceAlpha" operator="in" />
        </filter>
        <filter id={`${p}-shine`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="1.4" numOctaves="1" seed="21" result="noise" />
          <feColorMatrix
            in="noise"
            type="matrix"
            values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 2.6 -1.4"
            result="specks"
          />
          <feComposite in="specks" in2="SourceAlpha" operator="in" />
        </filter>
      </defs>

      {/* shadow on the counter */}
      <circle cx={C + 10} cy={C + 16} r="246" fill="#5a3a26" opacity="0.28" filter={`url(#${p}-soft)`} />

      {/* the tin */}
      <circle cx={C} cy={C} r="246" fill={`url(#${p}-tin)`} />
      <circle cx={C} cy={C} r="243" fill="none" stroke={`url(#${p}-rim)`} strokeWidth="6" />
      <circle cx={C} cy={C} r="226" fill={`url(#${p}-floor)`} />
      <circle cx={C} cy={C} r="226" fill="none" stroke="#857f76" strokeOpacity="0.45" strokeWidth="1.5" />
      {/* spun-steel rings */}
      {[40, 78, 116, 154, 192, 214].map((r) => (
        <circle key={r} cx={C} cy={C} r={r} fill="none" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="1" />
      ))}
      <path
        d="M 72 196 A 196 196 0 0 1 196 72"
        fill="none"
        stroke="#ffffff"
        strokeOpacity="0.55"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* the katoris */}
      {BOWLS.map(({ spice, x, y }, index) => (
        <g key={spice.name}>
          <circle cx={x + 3} cy={y + 5} r={BOWL} fill="#3d2a1e" opacity="0.32" filter={`url(#${p}-bowlshadow)`} />
          <circle cx={x} cy={y} r={BOWL} fill={`url(#${p}-katori)`} />
          <circle cx={x} cy={y} r={BOWL - 6} fill={`url(#${p}-wall)`} />
          <circle cx={x} cy={y} r={BOWL - 12} fill={`url(#${p}-${spice.name})`} />
          {spice.texture === "powder" || spice.texture === "salt" ? (
            <circle cx={x} cy={y} r={BOWL - 12} filter={`url(#${p}-grain)`} opacity="0.32" />
          ) : null}
          {spice.texture === "powder" ? (
            <circle cx={x} cy={y} r={BOWL - 12} filter={`url(#${p}-shine)`} opacity="0.22" />
          ) : null}
          <Texture spice={spice} x={x} y={y} index={index} />
          {/* the bowl's lip catches the light */}
          <path
            d={`M ${(x - BOWL + 4).toFixed(1)} ${y.toFixed(1)} A ${BOWL - 4} ${BOWL - 4} 0 0 1 ${x.toFixed(1)} ${(y - BOWL + 4).toFixed(1)}`}
            fill="none"
            stroke="#ffffff"
            strokeOpacity="0.8"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>
      ))}
    </svg>
  );
}
