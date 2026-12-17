const svg = (body: string, size = 24, sw = 2) =>
  `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

export const icons = {
  chat: (s = 28) =>
    `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3c5.25 0 9.5 3.69 9.5 8.25S17.25 19.5 12 19.5c-.98 0-1.93-.13-2.82-.37L4.6 21.1a.6.6 0 0 1-.8-.7l.98-3.53C3.3 15.4 2.5 13.4 2.5 11.25 2.5 6.69 6.75 3 12 3Z"/></svg>`,
  dots: (s = 28) =>
    `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3c5.25 0 9.5 3.69 9.5 8.25S17.25 19.5 12 19.5c-.98 0-1.93-.13-2.82-.37L4.6 21.1a.6.6 0 0 1-.8-.7l.98-3.53C3.3 15.4 2.5 13.4 2.5 11.25 2.5 6.69 6.75 3 12 3Z"/><circle cx="8" cy="11.25" r="1.3" fill="var(--hp-launcher-bg)"/><circle cx="12" cy="11.25" r="1.3" fill="var(--hp-launcher-bg)"/><circle cx="16" cy="11.25" r="1.3" fill="var(--hp-launcher-bg)"/></svg>`,
  help: (s = 28) => svg('<circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4 1c0 1.9-2.7 2.5-2.7 4"/><circle cx="12" cy="17.3" r=".6" fill="currentColor"/>', s, 2.2),
  headset: (s = 28) =>
    svg('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.8" y="13.5" width="4.2" height="6" rx="1.6"/><rect x="17" y="13.5" width="4.2" height="6" rx="1.6"/><path d="M19 19.5c0 1.4-1.6 2-3.5 2H13"/>', s, 2.1),
  wave: (s = 28) =>
    svg('<path d="M7 11.5V6.8a1.4 1.4 0 0 1 2.8 0V11"/><path d="M9.8 10.5V5.3a1.4 1.4 0 0 1 2.8 0v5.2"/><path d="M12.6 10.3V6.3a1.4 1.4 0 0 1 2.8 0v5.5"/><path d="M15.4 9.6a1.4 1.4 0 0 1 2.8 0V14a7 7 0 0 1-7 7h-.6a6.5 6.5 0 0 1-5-2.4L3 15.4a1.5 1.5 0 0 1 2.2-2L7 15"/>', s, 2),
  close: (s = 22) => svg('<path d="M6 6l12 12M18 6 6 18"/>', s, 2.4),
  chevronDown: (s = 26) => svg('<path d="m6 9.5 6 6 6-6"/>', s, 2.6),
  send: (s = 18) =>
    `<svg width="${s}" height="${s}" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M3.4 20.4a.9.9 0 0 1-1.2-1.1l2.2-6.5a1 1 0 0 1 .8-.6L13 11.5 5.2 10.8a1 1 0 0 1-.8-.6L2.2 3.7a.9.9 0 0 1 1.2-1.1l18.1 8.6a.9.9 0 0 1 0 1.6Z"/></svg>`,
  smile: (s = 20) => svg('<circle cx="12" cy="12" r="9.2"/><path d="M8.5 14.2a4.4 4.4 0 0 0 7 0"/><circle cx="9" cy="9.7" r=".9" fill="currentColor"/><circle cx="15" cy="9.7" r=".9" fill="currentColor"/>', s, 1.8),
  check: (s = 14) => svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>', s, 2.4),
  mail: (s = 16) => svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="m4 7 8 6 8-6"/>', s, 1.9),
  arrow: (s = 16) => svg('<path d="M5 12h14M13 6l6 6-6 6"/>', s, 2.2),
  retry: (s = 13) => svg('<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 4v4.5H8"/>', s, 2.2),
};

export type IconName = 'chat' | 'dots' | 'help' | 'headset' | 'wave';
