import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Captions, Mail, Pause, Play, RotateCcw, SkipBack, SkipForward, Sparkles, Volume2, VolumeX } from "lucide-react";
import { Button } from "../../components/ui/button";
import { cn } from "@/lib/utils";
import { STAGE_H, STAGE_W, clamp } from "./anim";
import { CHAPTERS } from "./chapters";
import { WelcomeScene } from "./scenes";

const synth: SpeechSynthesis | null = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;

/** A clear English voice if the browser has one (Indian English first, then natural-sounding ones). */
function pickVoice(): SpeechSynthesisVoice | null {
  const voices = synth?.getVoices() ?? [];
  const en = voices.filter((v) => v.lang.toLowerCase().startsWith("en"));
  const score = (v: SpeechSynthesisVoice) =>
    (/natural|neural|google|samantha|aria|jenny/i.test(v.name) ? 2 : 0) + (v.lang.toLowerCase() === "en-in" ? 3 : 0) + (v.localService ? 0 : 1);
  return en.sort((a, b) => score(b) - score(a))[0] ?? null;
}

/** Reading time for a caption when narration is off. */
const readMs = (text: string) => text.split(/\s+/).length * 400 + 1000;

/**
 * The getting-started "video": animated scenes + narration (browser text-to-speech)
 * + captions, with play/pause, chapters and keyboard controls.
 */
export default function GuidePlayer({ company, onNavigate }: { company: string; onNavigate: (path: string) => void }) {
  const [index, setIndex] = useState(0);
  const [t, setT] = useState(0);
  const [started, setStarted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [narrate, setNarrate] = useState(!!synth);
  const [speechDone, setSpeechDone] = useState(false);
  const [scale, setScale] = useState(1);
  const stageRef = useRef<HTMLDivElement>(null);
  const playingRef = useRef(playing);
  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);

  const chapter = CHAPTERS[index];
  const narrating = narrate && !!synth;
  const expected = narrating ? Math.max(chapter.minMs, readMs(chapter.narration) * 0.85) : Math.max(chapter.minMs, readMs(chapter.narration));

  // Fit the 640×360 stage to the available width.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / STAGE_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Clock: advances `t` while playing.
  useEffect(() => {
    if (!playing || ended) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(100, now - last); // don't jump after a background tab
      last = now;
      setT((x) => x + dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, ended]);

  // Narration for the current chapter.
  useEffect(() => {
    if (!synth || !started || !narrate || ended) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(chapter.narration);
    const voice = pickVoice();
    if (voice) u.voice = voice;
    u.rate = 1;
    let cancelled = false;
    u.onend = u.onerror = () => {
      if (!cancelled) setSpeechDone(true);
    };
    synth.speak(u);
    if (!playingRef.current) synth.pause();
    return () => {
      cancelled = true;
      synth.cancel();
    };
  }, [chapter, started, narrate, ended]);

  useEffect(() => {
    if (!synth || !started) return;
    if (playing) synth.resume();
    else synth.pause();
  }, [playing, started]);

  const goTo = (i: number) => {
    setIndex(clamp(i, 0, CHAPTERS.length - 1));
    setT(0);
    setSpeechDone(false);
    setEnded(false);
    setStarted(true);
    setPlaying(true);
  };

  // Move on when the animation is done and the narrator has finished (or captions had time to be read).
  const animationDone = t >= chapter.minMs;
  const readyToAdvance = narrating ? (animationDone && speechDone) || t >= chapter.minMs + 25000 : t >= expected;
  if (playing && !ended && readyToAdvance) {
    if (index < CHAPTERS.length - 1) {
      setIndex(index + 1);
      setT(0);
      setSpeechDone(false);
    } else {
      setEnded(true);
      setPlaying(false);
    }
  }

  const togglePlay = () => {
    if (ended) return goTo(0);
    if (!started) return goTo(0);
    setPlaying((p) => !p);
  };

  const toggleNarration = () => {
    setNarrate((n) => !n);
    setSpeechDone(false);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return; // don't hijack buttons
    if (e.key === " " || e.key === "k") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowRight") goTo(index + 1);
    else if (e.key === "ArrowLeft") goTo(index - 1);
  };

  const Scene = chapter.Scene;
  const chapterProgress = clamp(t / expected);

  return (
    <div className="space-y-3 outline-none" tabIndex={0} onKeyDown={onKeyDown} aria-label="Getting started video. Space to play or pause, arrow keys to change chapter.">
      {/* Stage */}
      <div ref={stageRef} className="relative w-full overflow-hidden rounded-lg border bg-card shadow-inner" style={{ height: STAGE_H * scale }}>
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: STAGE_W, height: STAGE_H, transform: `scale(${scale})` }}>
          {started ? <Scene key={chapter.id} t={t} company={company} /> : <WelcomeScene t={6000} company={company} />}
        </div>

        {!started && (
          <button
            type="button"
            onClick={() => goTo(0)}
            className="group absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/55 text-white backdrop-blur-[3px]"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-xl transition-transform group-hover:scale-110">
              <Play className="ml-1 h-7 w-7" fill="currentColor" />
            </span>
            <span className="text-base font-semibold drop-shadow">Watch the 2-minute guide</span>
            <span className="text-xs opacity-90 drop-shadow">{CHAPTERS.length} short chapters{synth ? " · with narration" : ""} · captions on</span>
          </button>
        )}

        {ended && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-background/90 p-6 text-center backdrop-blur-sm">
            <p className="text-xl font-bold">You're all set! 🎉</p>
            <p className="max-w-md text-sm text-muted-foreground">Start with the first two steps. Your first campaign is about 10 minutes away.</p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => onNavigate("/email/settings")}>
                <Mail /> Connect your mailbox
              </Button>
              <Button variant="outline" onClick={() => onNavigate("/email/templates/new")}>
                <Sparkles /> Write your first email with AI
              </Button>
              <Button variant="ghost" onClick={() => goTo(0)}>
                <RotateCcw /> Replay
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Chapter progress (click to jump) */}
      <div className="flex gap-1">
        {CHAPTERS.map((c, i) => (
          <button
            key={c.id}
            type="button"
            onClick={() => goTo(i)}
            title={`${i + 1}. ${c.title}`}
            aria-label={`Chapter ${i + 1}: ${c.title}`}
            aria-current={i === index && started ? "step" : undefined}
            className="group h-3 flex-1 py-1"
          >
            <span className="block h-1.5 overflow-hidden rounded-full bg-muted transition-all group-hover:h-2">
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${(ended || i < index ? 1 : i === index && started ? chapterProgress : 0) * 100}%` }}
              />
            </span>
          </button>
        ))}
      </div>

      {/* Captions */}
      <div className="min-h-[68px] rounded-lg bg-muted/50 px-4 py-2.5" aria-live="polite">
        <p className="mb-0.5 flex items-center gap-1.5 text-xs font-semibold text-primary">
          <Captions className="h-3.5 w-3.5" />
          {index + 1}/{CHAPTERS.length} · {chapter.title}
        </p>
        <p className="text-sm leading-relaxed">{chapter.narration}</p>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="icon-sm" onClick={() => goTo(index - 1)} disabled={index === 0} aria-label="Previous chapter">
          <SkipBack />
        </Button>
        <Button size="sm" onClick={togglePlay} className="min-w-[92px]">
          {ended ? (
            <>
              <RotateCcw /> Replay
            </>
          ) : playing ? (
            <>
              <Pause /> Pause
            </>
          ) : (
            <>
              <Play /> {started ? "Resume" : "Play"}
            </>
          )}
        </Button>
        <Button variant="outline" size="icon-sm" onClick={() => goTo(index + 1)} disabled={index === CHAPTERS.length - 1} aria-label="Next chapter">
          <SkipForward />
        </Button>
        {synth && (
          <Button variant="ghost" size="sm" onClick={toggleNarration} aria-pressed={narrate} title={narrate ? "Turn narration off" : "Turn narration on"}>
            {narrate ? <Volume2 /> : <VolumeX />} {narrate ? "Narration on" : "Narration off"}
          </Button>
        )}
        <div className="flex-1" />
        {chapter.path && (
          <Button variant="outline" size="sm" onClick={() => onNavigate(chapter.path!)} className={cn(!started && "invisible")}>
            Open this page <ArrowRight />
          </Button>
        )}
      </div>
    </div>
  );
}
