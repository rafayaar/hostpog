import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Replayer } from 'rrweb';
import { FastForward, Maximize2, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { clock } from '../lib/format';
import { cx } from './ui';

export type Marker = { t: number; label: string; kind: 'pageview' | 'click' | 'custom' | 'chat' | 'identify' };

const markerColor: Record<Marker['kind'], string> = {
  pageview: '#2563eb',
  click: '#a39e94',
  custom: '#e8590c',
  chat: '#15803d',
  identify: '#7c3aed',
};

/** What rrweb knows about each <video> and <audio> on the recorded page at the current moment. */
type MediaMap = Map<HTMLMediaElement, { isPlaying: boolean; muted: boolean; loop: boolean }>;

export type PlayerHandle = { seekTo: (absTs: number) => void };

export default function Player({
  events,
  markers = [],
  compact,
  onReady,
  onTime,
}: {
  events: any[];
  markers?: Marker[];
  compact?: boolean;
  onReady?: (h: PlayerHandle) => void;
  onTime?: (absTs: number) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const shell = useRef<HTMLDivElement>(null);
  const rep = useRef<Replayer | null>(null);
  const [dim, setDim] = useState({ width: 1280, height: 800 });
  const [scale, setScale] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [total, setTotal] = useState(0);
  const [start, setStart] = useState(0);
  const [speed, setSpeed] = useState(1);
  const [skip, setSkip] = useState(true);
  const [skipping, setSkipping] = useState(false);
  const [hover, setHover] = useState<{ x: number; t: number } | null>(null);
  const playingRef = useRef(false);
  playingRef.current = playing;
  const skipRef = useRef(skip);
  skipRef.current = skip;
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const [hasMedia, setHasMedia] = useState(false);
  const retried = useRef(new WeakSet<HTMLMediaElement>());

  // rrweb plays, pauses and seeks the page's media. This adds our mute button, keeps
  // "skip inactivity" from racing through a video someone was watching, and copes with
  // browsers that refuse to start sound on their own.
  const syncMedia = useCallback(() => {
    const r = rep.current as any;
    if (!r) return;
    let watching = false;
    (r.mediaManager?.mediaMap as MediaMap | undefined)?.forEach((state, el) => {
      if (!el.isConnected) return;
      setHasMedia(true);
      if (mutedRef.current && !el.muted) el.muted = true;
      if (!state.isPlaying || el.ended || el.error || el.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) return;
      // A muted loop is a background decoration, not something to slow down for.
      if (!(state.loop && state.muted)) watching = true;
      if (el.paused && el.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA && !retried.current.has(el)) {
        retried.current.add(el);
        el.play().catch((e) => {
          if (e.name !== 'NotAllowedError') return;
          // Show the picture without sound. The sound button turns it on, since that is a real click.
          mutedRef.current = true;
          setMuted(true);
          el.muted = true;
          el.play().catch(() => {});
        });
      }
    });
    const skipInactive = skipRef.current && !watching;
    if (r.config.skipInactive !== skipInactive) r.setConfig({ skipInactive });
  }, []);

  const toggleMuted = () => {
    mutedRef.current = !muted;
    setMuted(!muted);
    // Setting the speed makes rrweb put every media element back to its recorded volume and state.
    if (muted) rep.current?.setConfig({ speed });
    else syncMedia();
  };

  useEffect(() => {
    if (!stage.current || events.length < 2) return;
    stage.current.innerHTML = '';
    const r = new Replayer(events, {
      root: stage.current,
      skipInactive: true,
      showWarning: false,
      triggerFocus: false,
      mouseTail: { strokeStyle: 'rgba(232,89,12,.55)', lineWidth: 2, duration: 600, lineCap: 'round' },
      speed: 1,
    } as any);
    rep.current = r;
    const meta = r.getMetaData();
    setTotal(meta.totalTime);
    setStart(meta.startTime);
    setCur(0);
    setHasMedia(false);
    const metaEv = events.find((e) => e.type === 4);
    if (metaEv?.data?.width) setDim({ width: metaEv.data.width, height: metaEv.data.height });
    r.on('resize', (d: any) => d?.width && setDim({ width: d.width, height: d.height }));
    r.on('finish', () => setPlaying(false));
    r.on('skip-start', () => setSkipping(true));
    r.on('skip-end', () => setSkipping(false));
    r.pause(0);
    onReady?.({
      seekTo: (abs: number) => {
        const t = Math.max(0, Math.min(abs - meta.startTime - 600, meta.totalTime));
        if (playingRef.current) r.play(t);
        else r.pause(t);
        setCur(t);
      },
    });
    if (!compact) {
      r.play(0);
      setPlaying(true);
    }
    return () => {
      r.pause();
      (r as any).destroy?.();
      rep.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [events]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const loop = () => {
      const t = rep.current?.getCurrentTime() ?? 0;
      setCur(Math.min(t, total));
      onTime?.(start + t);
      syncMedia();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [playing, total, start, onTime, syncMedia]);

  useLayoutEffect(() => {
    const el = frame.current;
    if (!el) return;
    const fit = () => setScale(Math.min(el.clientWidth / dim.width, el.clientHeight / dim.height));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [dim]);

  const toggle = useCallback(() => {
    const r = rep.current;
    if (!r) return;
    if (playing) {
      r.pause();
      setPlaying(false);
    } else {
      r.play(cur >= total - 50 ? 0 : cur);
      setPlaying(true);
    }
  }, [playing, cur, total]);

  useEffect(() => {
    if (compact) return;
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        toggle();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const t = Math.max(0, Math.min(total, cur + (e.key === 'ArrowRight' ? 5000 : -5000)));
        playing ? rep.current?.play(t) : rep.current?.pause(t);
        setCur(t);
      }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [toggle, compact, total, cur, playing]);

  const seekFromEvent = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * total;
  };

  if (events.length < 2) {
    return <div className="grid place-items-center h-full text-[13px] text-muted bg-canvas rounded-xl">Not enough recording data to replay this session yet.</div>;
  }

  return (
    <div ref={shell} className={cx('flex flex-col h-full bg-[#1c1a17] overflow-hidden', compact ? 'rounded-xl' : 'rounded-2xl')}>
      <div ref={frame} className="relative flex-1 min-h-0 overflow-hidden bg-[#26231f]" onClick={toggle}>
        <div
          className="absolute left-1/2 top-1/2"
          style={{ width: dim.width, height: dim.height, transform: `translate(-50%, -50%) scale(${scale})`, transformOrigin: 'center' }}
        >
          <div ref={stage} className="size-full overflow-hidden rounded-sm bg-white" />
        </div>
        {skipping && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-black/70 text-white text-[12px] px-2.5 py-1 rounded-full">
            <FastForward className="size-3.5" /> Skipping inactivity
          </div>
        )}
        {!playing && !compact && (
          <div className="absolute inset-0 grid place-items-center pointer-events-none">
            <div className="size-14 rounded-full bg-black/55 grid place-items-center text-white backdrop-blur-sm">
              <Play className="size-6 translate-x-0.5" fill="currentColor" />
            </div>
          </div>
        )}
      </div>

      <div className={cx('shrink-0 text-[#e9e4d8]', compact ? 'px-3 pt-2 pb-2.5' : 'px-4 pt-3 pb-3.5')}>
        <div
          className="relative h-5 flex items-center cursor-pointer group"
          onMouseMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            setHover({ x: e.clientX - rect.left, t: seekFromEvent(e) });
          }}
          onMouseLeave={() => setHover(null)}
          onClick={(e) => {
            const t = seekFromEvent(e);
            playing ? rep.current?.play(t) : rep.current?.pause(t);
            setCur(t);
          }}
        >
          <div className="absolute inset-x-0 h-1 group-hover:h-1.5 transition-all rounded-full bg-white/15 overflow-hidden">
            <div className="h-full bg-brand" style={{ width: `${total ? (cur / total) * 100 : 0}%` }} />
          </div>
          {markers.map((m, i) => {
            const pos = ((m.t - start) / (total || 1)) * 100;
            if (pos < 0 || pos > 100 || m.kind === 'click') return null;
            return (
              <div
                key={i}
                title={m.label}
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[3px] h-3 rounded-full"
                style={{ left: `${pos}%`, background: markerColor[m.kind] }}
              />
            );
          })}
          <div className="absolute size-3 rounded-full bg-white shadow -translate-x-1/2 opacity-0 group-hover:opacity-100" style={{ left: `${total ? (cur / total) * 100 : 0}%` }} />
          {hover && (
            <div className="absolute -top-7 -translate-x-1/2 px-1.5 py-0.5 rounded bg-black text-[11px] tnum pointer-events-none" style={{ left: hover.x }}>
              {clock(hover.t)}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 mt-1.5">
          <button onClick={toggle} className="size-8 grid place-items-center rounded-lg hover:bg-white/10" aria-label={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause className="size-4" fill="currentColor" /> : <Play className="size-4" fill="currentColor" />}
          </button>
          <button
            onClick={() => {
              rep.current?.play(0);
              setPlaying(true);
            }}
            className="size-8 grid place-items-center rounded-lg hover:bg-white/10"
            aria-label="Restart"
          >
            <RotateCcw className="size-3.5" />
          </button>
          <span className="text-[12px] tnum text-white/70 ml-1 whitespace-nowrap">
            {clock(cur)} <span className="text-white/35">/ {clock(total)}</span>
          </span>
          <div className="flex-1" />
          {!compact && (
            <button
              onClick={() => {
                const v = !skip;
                setSkip(v);
                rep.current?.setConfig({ skipInactive: v });
              }}
              className={cx('h-7 px-2 rounded-md text-[12px] whitespace-nowrap hover:bg-white/10', skip ? 'text-white' : 'text-white/45')}
            >
              <span className="max-sm:hidden">Skip inactivity</span>
              <span className="sm:hidden">Skip</span> {skip ? 'on' : 'off'}
            </button>
          )}
          <button
            onClick={() => {
              const next = speed === 1 ? 2 : speed === 2 ? 4 : speed === 4 ? 8 : 1;
              setSpeed(next);
              rep.current?.setConfig({ speed: next });
            }}
            className="h-7 min-w-9 px-2 rounded-md text-[12px] font-semibold tnum hover:bg-white/10"
          >
            {speed}×
          </button>
          {hasMedia && (
            <button onClick={toggleMuted} className="size-8 grid place-items-center rounded-lg hover:bg-white/10" aria-label={muted ? 'Turn sound on' : 'Mute'} title={muted ? 'Turn sound on' : 'Mute'}>
              {muted ? <VolumeX className="size-4 text-white/60" /> : <Volume2 className="size-4" />}
            </button>
          )}
          {/* iPhones can only show videos in full screen, not pages. */}
          {document.fullscreenEnabled && (
            <button onClick={() => shell.current?.requestFullscreen?.()} className="size-8 grid place-items-center rounded-lg hover:bg-white/10" aria-label="Fullscreen">
              <Maximize2 className="size-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function markersFromEvents(events: { name: string; t?: number; ts?: string; path?: string | null; properties?: any }[]): Marker[] {
  return events.map((e) => {
    const t = e.t ?? new Date(e.ts!).getTime();
    if (e.name === '$pageview') return { t, label: `Viewed ${e.path || '/'}`, kind: 'pageview' as const };
    if (e.name === '$click') return { t, label: `Clicked ${e.properties?.text || e.properties?.tag || ''}`, kind: 'click' as const };
    if (e.name === '$identify') return { t, label: 'Identified', kind: 'identify' as const };
    return { t, label: e.name, kind: 'custom' as const };
  });
}
