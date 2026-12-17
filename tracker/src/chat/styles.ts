import type { Settings } from './widget';

export function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(n)) return [232, 89, 12];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function luminance([r, g, b]: [number, number, number]) {
  const f = (c: number) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

/** Pick black or white text, whichever reads better on the brand color. */
export function onColor(hex: string) {
  const L = luminance(hexToRgb(hex));
  // White reads well on most brand colors; switch to near-black only for light ones.
  return 1.05 / (L + 0.05) >= 3 ? '#ffffff' : '#141416';
}

const fonts: Record<string, string> = {
  system: `-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", Roboto, Arial, sans-serif`,
  rounded: `ui-rounded, "SF Pro Rounded", "Nunito", "Varela Round", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`,
  serif: `ui-serif, "New York", "Iowan Old Style", Georgia, "Times New Roman", serif`,
};

export function css(w: Settings) {
  const [r, g, b] = hexToRgb(w.brandColor);
  const on = onColor(w.brandColor);
  const R = Math.max(0, Math.min(w.radius, 28));
  const side = w.position === 'left' ? 'left' : 'right';
  const size = Math.max(44, Math.min(w.launcherSize, 80));

  const light = `
    --hp-bg: #ffffff; --hp-surface: #f3f3f5; --hp-surface-2: #e9e9ed; --hp-text: #17171c; --hp-muted: #6b6b76;
    --hp-border: rgba(17, 17, 26, 0.08); --hp-shadow: 0 24px 60px -12px rgba(17, 17, 26, 0.28), 0 0 0 1px rgba(17,17,26,0.06);
    --hp-soft: rgba(${r},${g},${b},0.1); --hp-input: #ffffff;`;
  const dark = `
    --hp-bg: #18181c; --hp-surface: #26262c; --hp-surface-2: #303037; --hp-text: #ededf0; --hp-muted: #9c9ca6;
    --hp-border: rgba(255,255,255,0.08); --hp-shadow: 0 24px 60px -12px rgba(0,0,0,0.6), 0 0 0 1px rgba(255,255,255,0.07);
    --hp-soft: rgba(${r},${g},${b},0.18); --hp-input: #1f1f24;`;

  return `
:host { all: initial; }
.hp-root {
  ${w.theme === 'dark' ? dark : light}
  --hp-brand: rgb(${r},${g},${b}); --hp-on-brand: ${on}; --hp-launcher-bg: rgb(${r},${g},${b});
  --hp-r: ${R}px; --hp-r-sm: ${Math.max(4, R * 0.75)}px; --hp-size: ${size}px;
  --hp-x: ${w.offsetX}px; --hp-y: ${w.offsetY}px;
  font-family: ${fonts[w.font] || fonts.system};
  font-size: 14.5px; line-height: 1.45; color: var(--hp-text);
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
  position: fixed; z-index: 2147483000; ${side}: var(--hp-x); bottom: var(--hp-y);
  display: flex; flex-direction: column; align-items: ${side === 'right' ? 'flex-end' : 'flex-start'};
}
${w.theme === 'auto' ? `@media (prefers-color-scheme: dark) { .hp-root { ${dark} } }` : ''}
:where(.hp-root) *, :where(.hp-root) *::before, :where(.hp-root) *::after { box-sizing: border-box; }
:where(.hp-root button) { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; }
:where(.hp-root a) { color: inherit; }
.hp-root.hp-hidden { display: none; }

/* Launcher */
.hp-launcher {
  position: relative; height: var(--hp-size); min-width: var(--hp-size);
  border-radius: calc(var(--hp-size) / 2); background: var(--hp-launcher-bg); color: var(--hp-on-brand);
  display: inline-flex; align-items: center; justify-content: center; gap: 10px;
  box-shadow: 0 10px 30px -6px rgba(${r},${g},${b},0.55), 0 4px 10px rgba(0,0,0,0.12);
  transition: transform .25s cubic-bezier(.2,.9,.3,1.2), box-shadow .2s ease;
}
.hp-launcher:hover { transform: scale(1.06); }
.hp-launcher:active { transform: scale(0.96); }
.hp-launcher:focus-visible { outline: 3px solid rgba(${r},${g},${b},0.45); outline-offset: 3px; }
.hp-launcher.pill { padding: 0 22px 0 18px; }
.hp-launcher.pill .hp-l-label { font-weight: 600; font-size: 15px; letter-spacing: -0.01em; white-space: nowrap; }
.hp-l-icons { position: relative; width: 30px; height: 30px; display: grid; place-items: center; }
.hp-l-icons > * { position: absolute; inset: 0; display: grid; place-items: center; transition: transform .3s cubic-bezier(.2,.9,.3,1.1), opacity .2s ease; }
.hp-l-icons img { width: 30px; height: 30px; object-fit: contain; border-radius: 6px; }
.hp-l-close { opacity: 0; transform: rotate(-90deg) scale(.6); }
.hp-open .hp-l-main { opacity: 0; transform: rotate(90deg) scale(.6); }
.hp-open .hp-l-close { opacity: 1; transform: none; }
.hp-open .hp-launcher.pill .hp-l-label { display: none; }
.hp-open .hp-launcher.pill { padding: 0; width: var(--hp-size); }
.hp-badge {
  position: absolute; top: -3px; ${side === 'right' ? 'right' : 'left'}: -3px; min-width: 21px; height: 21px; padding: 0 6px;
  border-radius: 11px; background: #ef4444; color: #fff; font-size: 11.5px; font-weight: 700;
  display: grid; place-items: center; border: 2px solid #fff;
}
.hp-badge.hp-pop { animation: hp-pop .35s cubic-bezier(.2,.9,.3,1.4); }

/* Floating preview card above the launcher */
.hp-nudge {
  width: 300px; max-width: calc(100vw - 40px); margin-bottom: 14px; background: var(--hp-bg); color: var(--hp-text);
  border-radius: var(--hp-r); box-shadow: var(--hp-shadow); padding: 14px 16px 15px; position: relative; cursor: pointer;
  animation: hp-rise .4s cubic-bezier(.2,.9,.3,1.1); text-align: left;
}
.hp-nudge-head { display: flex; align-items: center; gap: 9px; margin-bottom: 7px; font-size: 13px; color: var(--hp-muted); }
.hp-nudge-head b { color: var(--hp-text); font-weight: 600; }
.hp-nudge-body { font-size: 14.5px; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
.hp-nudge-x {
  position: absolute; top: -10px; ${side}: -6px; width: 26px; height: 26px; border-radius: 50%;
  background: var(--hp-bg) !important; box-shadow: 0 2px 8px rgba(0,0,0,.18); display: grid; place-items: center; color: var(--hp-muted) !important;
  opacity: 0; transition: opacity .15s;
}
.hp-nudge:hover .hp-nudge-x { opacity: 1; }

/* Panel */
.hp-panel {
  width: 384px; height: min(680px, calc(100vh - var(--hp-size) - var(--hp-y) - 40px)); min-height: 360px;
  margin-bottom: 16px; background: var(--hp-bg); border-radius: var(--hp-r); box-shadow: var(--hp-shadow);
  display: flex; flex-direction: column; overflow: hidden;
  transform-origin: bottom ${side}; animation: hp-open .32s cubic-bezier(.2,.9,.3,1.05);
}
.hp-panel.hp-closing { animation: hp-close .2s ease forwards; }

.hp-header { position: relative; padding: 18px 18px 24px; flex-shrink: 0; transition: padding .25s ease; }
.hp-header.brand { background: var(--hp-brand); color: var(--hp-on-brand); }
.hp-header.soft { background: var(--hp-soft); color: var(--hp-text); }
.hp-header.minimal { background: var(--hp-bg); color: var(--hp-text); border-bottom: 1px solid var(--hp-border); }
.hp-h-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.hp-h-team { display: flex; align-items: center; gap: 10px; min-width: 0; }
.hp-h-name { font-weight: 650; font-size: 15.5px; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.hp-h-status { font-size: 12.5px; opacity: .82; display: flex; align-items: center; gap: 6px; margin-top: 1px; }
.hp-dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; box-shadow: 0 0 0 2px rgba(34,197,94,.25); flex-shrink: 0; }
.hp-dot.away { background: #a1a1aa; box-shadow: 0 0 0 2px rgba(161,161,170,.25); }
.hp-icon-btn { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; opacity: .85; transition: background .15s, opacity .15s; flex-shrink: 0; }
.hp-icon-btn:hover { opacity: 1; background: rgba(127,127,127,.16); }
.hp-hero { margin-top: 26px; }
.hp-hero h2 { margin: 0; font-size: 26px; line-height: 1.15; font-weight: 700; letter-spacing: -0.025em; }
.hp-hero p { margin: 8px 0 0; font-size: 14.5px; opacity: .85; line-height: 1.45; }
.hp-header.compact .hp-hero { display: none; }
.hp-header.compact { padding: 14px 14px 14px 16px; }

/* Avatars */
.hp-avatars { display: flex; flex-shrink: 0; }
.hp-avatars .hp-av { margin-left: -9px; border: 2px solid var(--hp-av-ring, var(--hp-brand)); }
.hp-avatars .hp-av:first-child { margin-left: 0; }
.hp-header.soft .hp-avatars, .hp-header.minimal .hp-avatars { --hp-av-ring: var(--hp-bg); }
.hp-av {
  width: 34px; height: 34px; border-radius: 50%; flex-shrink: 0; position: relative; overflow: hidden;
  display: grid; place-items: center; font-size: 13px; font-weight: 650; color: #fff; background: #71717a;
}
.hp-av img { width: 100%; height: 100%; object-fit: cover; }
.hp-av.sm { width: 28px; height: 28px; font-size: 11px; }
.hp-av.xs { width: 24px; height: 24px; font-size: 10px; }

/* Messages */
.hp-body { flex: 1; overflow-y: auto; overscroll-behavior: contain; padding: 18px 16px 8px; display: flex; flex-direction: column; scroll-behavior: smooth; }
.hp-body::-webkit-scrollbar { width: 6px; }
.hp-body::-webkit-scrollbar-thumb { background: var(--hp-surface-2); border-radius: 3px; }
.hp-day { align-self: center; font-size: 11.5px; color: var(--hp-muted); margin: 6px 0 14px; font-weight: 500; }
.hp-row { display: flex; gap: 8px; align-items: flex-end; margin-top: 3px; }
.hp-row.hp-new { animation: hp-msg .28s cubic-bezier(.2,.9,.3,1.1); }
.hp-row.first { margin-top: 14px; }
.hp-row.me { justify-content: flex-end; }
.hp-row .hp-av-slot { width: 28px; flex-shrink: 0; }
.hp-col { display: flex; flex-direction: column; max-width: 78%; min-width: 0; }
.hp-row.me .hp-col { align-items: flex-end; }
.hp-author { font-size: 12px; color: var(--hp-muted); margin: 0 0 4px 4px; font-weight: 500; }
.hp-bubble {
  padding: 9px 13px; border-radius: var(--hp-r-sm); background: var(--hp-surface); color: var(--hp-text);
  white-space: pre-wrap; word-wrap: break-word; overflow-wrap: anywhere; font-size: 14.5px; line-height: 1.45;
}
.hp-bubble a { text-decoration: underline; text-underline-offset: 2px; }
.hp-row.them .hp-bubble { border-bottom-left-radius: 6px; }
.hp-row.them:not(.last) .hp-bubble { border-bottom-left-radius: 6px; }
.hp-row.me .hp-bubble { background: var(--hp-brand); color: var(--hp-on-brand); border-bottom-right-radius: 6px; }
.hp-row.me.failed .hp-bubble { opacity: .55; }
.hp-meta { font-size: 11.5px; color: var(--hp-muted); margin: 5px 4px 0; display: flex; align-items: center; gap: 4px; }
.hp-meta .hp-retry { color: #ef4444; display: inline-flex; gap: 4px; align-items: center; font-weight: 600; }
.hp-sys { align-self: center; text-align: center; font-size: 12px; color: var(--hp-muted); margin: 14px 20px 4px; }
.hp-typing { display: inline-flex; gap: 4px; padding: 13px 15px; }
.hp-typing i { width: 7px; height: 7px; border-radius: 50%; background: var(--hp-muted); opacity: .5; animation: hp-blink 1.2s infinite; }
.hp-typing i:nth-child(2) { animation-delay: .15s; } .hp-typing i:nth-child(3) { animation-delay: .3s; }

/* Inline cards */
.hp-card { margin: 14px 0 4px 36px; padding: 14px; border-radius: var(--hp-r-sm); background: var(--hp-bg); border: 1px solid var(--hp-border); box-shadow: 0 4px 14px -6px rgba(0,0,0,.12); }
.hp-card.wide { margin-left: 0; }
.hp-card-title { font-weight: 600; font-size: 14px; margin-bottom: 3px; }
.hp-card-text { font-size: 13px; color: var(--hp-muted); margin-bottom: 11px; }
.hp-field { display: flex; align-items: center; gap: 6px; border: 1px solid var(--hp-border); background: var(--hp-input); border-radius: 11px; padding: 4px 4px 4px 11px; transition: border-color .15s, box-shadow .15s; }
.hp-field + .hp-field { margin-top: 8px; }
.hp-field:focus-within { border-color: var(--hp-brand); box-shadow: 0 0 0 3px rgba(${r},${g},${b},.15); }
.hp-field svg { color: var(--hp-muted); flex-shrink: 0; }
.hp-field input { flex: 1; min-width: 0; border: 0; outline: 0; background: transparent; font: inherit; font-size: 14px; color: var(--hp-text); padding: 7px 0; }
.hp-field input::placeholder { color: var(--hp-muted); }
.hp-go { width: 34px; height: 34px; border-radius: 8px; background: var(--hp-brand) !important; color: var(--hp-on-brand) !important; display: grid; place-items: center; flex-shrink: 0; }
.hp-btn { width: 100%; margin-top: 10px; height: 42px; border-radius: 11px; background: var(--hp-brand) !important; color: var(--hp-on-brand) !important; font-weight: 600 !important; display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
.hp-btn:disabled, .hp-go:disabled { opacity: .5; cursor: default; }
.hp-done { display: flex; align-items: flex-start; gap: 8px; line-height: 1.4; font-size: 13px; color: var(--hp-muted); }
.hp-done svg { color: #16a34a; flex-shrink: 0; margin-top: 2px; }
.hp-done b { color: var(--hp-text); font-weight: 600; }
.hp-err { color: #ef4444; font-size: 12.5px; margin-top: 7px; }

/* Composer */
.hp-composer { flex-shrink: 0; padding: 10px 12px 12px; border-top: 1px solid var(--hp-border); position: relative; background: var(--hp-bg); }
.hp-compose-box { display: flex; align-items: flex-end; gap: 4px; background: var(--hp-surface); border-radius: 16px; padding: 5px 5px 5px 14px; border: 1px solid transparent; transition: border-color .15s, background .15s; }
.hp-compose-box:focus-within { background: var(--hp-input); border-color: var(--hp-border); box-shadow: 0 0 0 3px rgba(${r},${g},${b},.12); }
.hp-compose-box textarea { flex: 1; resize: none; border: 0; outline: 0; background: transparent; font: inherit; font-size: 14.5px; color: var(--hp-text); max-height: 120px; min-height: 24px; padding: 7px 0; line-height: 1.4; }
.hp-compose-box textarea::placeholder { color: var(--hp-muted); }
.hp-tool { width: 34px; height: 34px; border-radius: 10px; display: grid; place-items: center; color: var(--hp-muted) !important; transition: background .15s, color .15s; flex-shrink: 0; }
.hp-tool:hover { background: var(--hp-surface-2) !important; color: var(--hp-text) !important; }
.hp-send { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; background: var(--hp-brand) !important; color: var(--hp-on-brand) !important; transition: transform .15s, opacity .15s; flex-shrink: 0; }
.hp-send:disabled { opacity: .35; cursor: default; transform: scale(.92); }
.hp-emoji { position: absolute; bottom: calc(100% - 4px); ${side}: 12px; background: var(--hp-bg); border-radius: 14px; box-shadow: var(--hp-shadow); padding: 8px; display: grid; grid-template-columns: repeat(8, 1fr); gap: 2px; animation: hp-rise .2s ease; z-index: 2; }
.hp-emoji button { width: 34px; height: 34px; border-radius: 8px; font-size: 20px; display: grid; place-items: center; }
.hp-emoji button:hover { background: var(--hp-surface) !important; }
.hp-brandline { text-align: center; font-size: 11.5px; color: var(--hp-muted); padding-top: 9px; }
.hp-brandline a { text-decoration: none; font-weight: 600; }
.hp-brandline a:hover { color: var(--hp-text); }

@keyframes hp-open { from { opacity: 0; transform: translateY(14px) scale(.96); } to { opacity: 1; transform: none; } }
@keyframes hp-close { to { opacity: 0; transform: translateY(10px) scale(.97); } }
@keyframes hp-rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
@keyframes hp-msg { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
@keyframes hp-pop { from { transform: scale(0); } to { transform: scale(1); } }
@keyframes hp-blink { 0%, 60%, 100% { opacity: .35; transform: translateY(0); } 30% { opacity: .9; transform: translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .hp-root * { animation: none !important; transition: none !important; } }

@media (max-width: 480px) {
  .hp-root.hp-open { inset: 0; }
  .hp-open .hp-panel { position: fixed; inset: 0; width: 100%; height: 100%; max-height: none; border-radius: 0; margin: 0; }
  .hp-open .hp-launcher { display: none; }
  ${w.hideOnMobile ? '.hp-root { display: none; }' : ''}
}
`;
}
