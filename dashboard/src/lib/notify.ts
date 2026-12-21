let ctx: AudioContext | null = null;

export function ping() {
  try {
    ctx = ctx || new AudioContext();
    const tone = (f: number, start: number) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ctx!.currentTime + start);
      g.gain.exponentialRampToValueAtTime(0.1, ctx!.currentTime + start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx!.currentTime + start + 0.28);
      o.connect(g).connect(ctx!.destination);
      o.start(ctx!.currentTime + start);
      o.stop(ctx!.currentTime + start + 0.3);
    };
    tone(660, 0);
    tone(990, 0.12);
  } catch {}
}

export function desktopNotify(title: string, body: string, onClick?: () => void) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || !document.hidden) return;
  let n: Notification;
  try {
    n = new Notification(title, { body, tag: 'hostpog-' + title, silent: true });
  } catch {
    return; // Android Chrome has Notification but doesn't allow creating one from a page
  }
  n.onclick = () => {
    window.focus();
    onClick?.();
    n.close();
  };
}
