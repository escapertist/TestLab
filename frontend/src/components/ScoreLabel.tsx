import type { ReactNode } from "react";

const TONES = {
  emerald: "bg-emerald-100 text-emerald-800",
  blue: "bg-sky-100 text-sky-800",
  red: "bg-red-100 text-red-700",
} as const;

export type ScoreTone = keyof typeof TONES;

export function ScoreLabel({ children, tone }: { children: ReactNode; tone: ScoreTone }) {
  return (
    <span className={`inline-block rounded-full px-3 py-1 text-sm font-semibold ${TONES[tone]}`}>
      {children}
    </span>
  );
}
