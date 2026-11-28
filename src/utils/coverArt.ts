// Deterministic high-aesthetic SVG artwork generator in MUSE's romantic rose-violet palette

interface Palette {
  bg1: string;
  bg2: string;
  accent1: string;
  accent2: string;
  ink: string;
}

const PALETTES: Palette[] = [
  { bg1: '#3B0A35', bg2: '#831843', accent1: '#F472B6', accent2: '#C084FC', ink: '#FDF2F8' },
  { bg1: '#2E1065', bg2: '#9D174D', accent1: '#FB7185', accent2: '#DDD6FE', ink: '#FAF5FF' },
  { bg1: '#4C0519', bg2: '#6B21A8', accent1: '#F9A8D4', accent2: '#A78BFA', ink: '#FFF1F2' },
  { bg1: '#1E1B4B', bg2: '#BE185D', accent1: '#FBCFE8', accent2: '#C4B5FD', ink: '#FDF4FF' },
  { bg1: '#500724', bg2: '#581C87', accent1: '#FDA4AF', accent2: '#E879F9', ink: '#FFF5F7' },
  { bg1: '#311042', bg2: '#DB2777', accent1: '#F5D0FE', accent2: '#FDE047', ink: '#FFF7FA' },
  { bg1: '#4A044E', bg2: '#BE123C', accent1: '#F0ABFC', accent2: '#FBBF24', ink: '#FDF2F8' },
  { bg1: '#1F0B2E', bg2: '#7E22CE', accent1: '#F43F5E', accent2: '#F9A8D4', ink: '#FAF5FF' },
];

function hashSeed(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getArtworkColors(seed: string): Palette {
  const hash = hashSeed(seed || 'muse');
  return PALETTES[hash % PALETTES.length];
}

export function getArtworkMotif(seed: string): number {
  return hashSeed(seed || 'muse') % 5;
}

export function generateSvgArtworkUrl(seed: string, label?: string): string {
  const palette = getArtworkColors(seed);
  const motif = getArtworkMotif(seed);
  const hash = hashSeed(seed);
  const angle = (hash % 180) + 20;
  const cx1 = 25 + (hash % 50);
  const cy1 = 25 + ((hash >> 3) % 50);
  const safeLabel = (label || '').slice(0, 2).toUpperCase().replace(/[<>&"']/g, '');

  let shapes = '';
  if (motif === 0) {
    // Vinyl & twilight sun
    shapes = `
      <circle cx="160" cy="160" r="102" fill="none" stroke="${palette.accent1}" stroke-opacity="0.35" stroke-width="1.5"/>
      <circle cx="160" cy="160" r="76" fill="none" stroke="${palette.accent2}" stroke-opacity="0.4" stroke-width="1"/>
      <circle cx="160" cy="160" r="46" fill="${palette.accent1}" fill-opacity="0.22"/>
      <circle cx="160" cy="160" r="14" fill="${palette.ink}" fill-opacity="0.9"/>
    `;
  } else if (motif === 1) {
    // Dalat mist waves
    shapes = `
      <circle cx="${cx1 * 2.2}" cy="${cy1 * 1.4}" r="42" fill="${palette.accent1}" fill-opacity="0.45"/>
      <path d="M0 210 Q 80 150 160 195 T 320 185 L 320 320 L 0 320 Z" fill="${palette.accent2}" fill-opacity="0.28"/>
      <path d="M0 245 Q 95 190 190 230 T 320 220 L 320 320 L 0 320 Z" fill="${palette.accent1}" fill-opacity="0.35"/>
    `;
  } else if (motif === 2) {
    // Acoustic sound rings
    shapes = `
      <ellipse cx="160" cy="160" rx="115" ry="52" transform="rotate(${angle} 160 160)" fill="none" stroke="${palette.accent1}" stroke-width="2" stroke-opacity="0.5"/>
      <ellipse cx="160" cy="160" rx="85" ry="38" transform="rotate(${angle + 35} 160 160)" fill="none" stroke="${palette.accent2}" stroke-width="1.5" stroke-opacity="0.6"/>
      <circle cx="160" cy="160" r="24" fill="${palette.accent1}" fill-opacity="0.65"/>
    `;
  } else if (motif === 3) {
    // Saigon rain bokeh
    shapes = `
      <circle cx="88" cy="102" r="38" fill="${palette.accent1}" fill-opacity="0.32"/>
      <circle cx="222" cy="128" r="54" fill="${palette.accent2}" fill-opacity="0.26"/>
      <circle cx="148" cy="214" r="44" fill="${palette.accent1}" fill-opacity="0.38"/>
      <line x1="60" y1="40" x2="36" y2="110" stroke="${palette.ink}" stroke-opacity="0.3" stroke-width="1.5"/>
      <line x1="250" y1="70" x2="226" y2="145" stroke="${palette.ink}" stroke-opacity="0.25" stroke-width="1.5"/>
    `;
  } else {
    // Romantic arch window
    shapes = `
      <path d="M84 320 L84 148 A76 76 0 0 1 236 148 L236 320 Z" fill="${palette.accent2}" fill-opacity="0.2"/>
      <path d="M108 320 L108 156 A52 52 0 0 1 212 156 L212 320 Z" fill="${palette.accent1}" fill-opacity="0.32"/>
      <circle cx="160" cy="136" r="20" fill="${palette.ink}" fill-opacity="0.75"/>
    `;
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${palette.bg1}"/>
        <stop offset="100%" stop-color="${palette.bg2}"/>
      </linearGradient>
    </defs>
    <rect width="320" height="320" fill="url(#g)"/>
    ${shapes}
    ${
      safeLabel
        ? `<text x="26" y="290" font-family="Georgia, serif" font-size="22" font-weight="600" fill="${palette.ink}" fill-opacity="0.82">${safeLabel}</text>`
        : ''
    }
  </svg>`;

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
