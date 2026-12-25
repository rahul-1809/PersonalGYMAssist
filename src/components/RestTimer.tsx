import { useEffect, useState } from 'react';
import { Pause, Play, RotateCcw, Timer } from 'lucide-react';

const PRESETS = [60, 90, 120, 180];

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function RestTimer() {
  const [duration, setDuration] = useState<number>(90);
  const [remaining, setRemaining] = useState<number>(90);
  const [running, setRunning] = useState<boolean>(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(200);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  function selectPreset(sec: number) {
    setDuration(sec);
    setRemaining(sec);
    setRunning(false);
  }

  function handleToggle() {
    if (remaining === 0) {
      setRemaining(duration);
      setRunning(true);
      return;
    }
    setRunning((r) => !r);
  }

  function handleReset() {
    setRunning(false);
    setRemaining(duration);
  }

  return (
    <section
      aria-label="Rest timer"
      className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-800 bg-stone-900 p-3.5"
    >
      <div className="flex items-center gap-2.5">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-orange-500/15 text-orange-400">
          <Timer className="h-4 w-4" />
        </div>
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wide text-stone-400">Rest Timer</p>
          <p className={`font-stat text-2xl font-bold leading-none ${remaining === 0 ? 'text-sky-300' : 'text-stone-50'}`}>
            {remaining === 0 ? 'Done!' : formatTime(remaining)}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((sec) => (
          <button
            key={sec}
            type="button"
            onClick={() => selectPreset(sec)}
            className={`min-h-[36px] rounded-lg px-2.5 text-xs font-semibold transition ${
              duration === sec
                ? 'bg-orange-500/20 text-orange-300 ring-1 ring-orange-500/40'
                : 'bg-stone-950 text-stone-400 hover:bg-stone-800 hover:text-stone-200'
            }`}
          >
            {sec}s
          </button>
        ))}
        <button
          type="button"
          onClick={handleToggle}
          aria-label={running ? 'Pause timer' : 'Start timer'}
          className="flex h-9 w-9 items-center justify-center rounded-lg bg-orange-500 text-stone-950 hover:bg-orange-400"
        >
          {running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset timer"
          className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-700 bg-stone-950 text-stone-300 hover:bg-stone-800"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </section>
  );
}
