// Marking scheme. Check NTA's current rules and change here if needed.
export const MARKS_CORRECT = 4;
export const MARKS_WRONG_MCQ = -1;
export const MARKS_WRONG_NUMERICAL = 0;
export const QUESTIONS_PER_TEST = 20;
export const SECONDS_PER_QUESTION = 144; // chapter-test pacing: 3 hours / 75 questions
// Nominal size of a full paper; the paper itself is served in full (75 for
// 2020/2025/2026, 90 for 2019 and 2021–2024) minus any question whose answer is
// unavailable ("Scan QR" in both the PDF key and the legacy CSV).
export const FULL_TEST_QUESTION_COUNT = 75;
// A paper listing needs at least this many scorable questions; the handful of
// ScanQR questions must not hide an otherwise complete paper.
export const MIN_FULL_TEST_QUESTIONS = 70;
export const FULL_TEST_DURATION_SECONDS = 3 * 60 * 60;

export type Outcome = 'correct' | 'wrong' | 'skipped';

export function grade(type: string, selected: string, answer: string): Outcome {
  const s = selected.trim();
  if (!s) return 'skipped';
  const a = answer.trim();
  if (type === 'numerical') {
    const sn = Number(s);
    // Alternative keys from source PDFs, e.g. "4 or 3.5": any listed value/range counts.
    if (/ or /i.test(a)) {
      const ok = a.split(/\s+or\s+/i).some((part) => {
        const p = part.trim();
        const r = p.match(/^(-?[\d.]+)\s*to\s*(-?[\d.]+)$/i);
        if (r) {
          const lo = Number(r[1]), hi = Number(r[2]);
          return Number.isFinite(sn) && sn >= lo && sn <= hi;
        }
        const an = Number(p);
        return Number.isFinite(sn) && Number.isFinite(an) && Math.abs(sn - an) <= 0.01;
      });
      return ok ? 'correct' : 'wrong';
    }
    // Range keys from source PDFs, e.g. "189494 to 189495": accept anything inside.
    const range = a.match(/^(-?[\d.]+)\s*to\s*(-?[\d.]+)$/i);
    if (range) {
      const lo = Number(range[1]), hi = Number(range[2]);
      if (Number.isFinite(sn) && Number.isFinite(lo) && Number.isFinite(hi)) {
        return sn >= lo && sn <= hi ? 'correct' : 'wrong';
      }
    }
    const an = Number(a);
    if (Number.isFinite(sn) && Number.isFinite(an)) return Math.abs(sn - an) <= 0.01 ? 'correct' : 'wrong';
  }
  // Dual/multi-correct source keys, e.g. "B, D": any listed option counts (letters only, so junk like "ScanQR" never matches).
  if (/^[ABCD][,\s]*([ABCD][,\s]*)+$/i.test(a)) {
    const letters = a.toUpperCase().replace(/[^ABCD]/g, '');
    return letters.includes(s.toUpperCase()) ? 'correct' : 'wrong';
  }
  return s.toUpperCase() === a.toUpperCase() ? 'correct' : 'wrong';
}

export function marksFor(type: string, outcome: Outcome): number {
  if (outcome === 'correct') return MARKS_CORRECT;
  if (outcome === 'skipped') return 0;
  return type === 'numerical' ? MARKS_WRONG_NUMERICAL : MARKS_WRONG_MCQ;
}
