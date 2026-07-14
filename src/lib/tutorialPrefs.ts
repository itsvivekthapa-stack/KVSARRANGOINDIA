// Local persistence for tutorial preferences & progress.
const DISMISS_KEY = "kvs.tutorial.dismissed.v1";
const PROGRESS_KEY = "kvs.tutorial.progress.v1";
const COMPLETED_KEY = "kvs.tutorial.completed.v1";

export function isDismissed(): boolean {
  try { return localStorage.getItem(DISMISS_KEY) === "1"; } catch { return false; }
}
export function setDismissed(v: boolean) {
  try { v ? localStorage.setItem(DISMISS_KEY, "1") : localStorage.removeItem(DISMISS_KEY); } catch {}
}

export type Progress = { time: number; duration: number };
export function getProgress(): Progress | null {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (typeof p?.time === "number" && typeof p?.duration === "number") return p;
    return null;
  } catch { return null; }
}
export function saveProgress(time: number, duration: number) {
  try { localStorage.setItem(PROGRESS_KEY, JSON.stringify({ time, duration })); } catch {}
}
export function clearProgress() {
  try { localStorage.removeItem(PROGRESS_KEY); } catch {}
}

export function isCompleted(): boolean {
  try { return localStorage.getItem(COMPLETED_KEY) === "1"; } catch { return false; }
}
export function setCompleted(v: boolean) {
  try { v ? localStorage.setItem(COMPLETED_KEY, "1") : localStorage.removeItem(COMPLETED_KEY); } catch {}
}

export function formatRemaining(seconds: number): string {
  if (!isFinite(seconds) || seconds <= 0) return "0 sec";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  if (m <= 0) return `${s} sec remaining`;
  if (s === 0) return `${m} min remaining`;
  return `${m} min ${s} sec remaining`;
}

export function formatTime(seconds: number): string {
  if (!isFinite(seconds) || seconds < 0) seconds = 0;
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}
