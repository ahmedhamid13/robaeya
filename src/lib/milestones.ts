export interface Milestone {
  id: string;
  threshold: number;
  title: string;
  description: string;
}

export interface MilestoneProgress {
  unlocked: Milestone[];
  current: Milestone | null;
  next: Milestone | null;
  remaining: number;
  progressPercent: number;
}

export const MILESTONES: readonly Milestone[] = [
  {
    id: "blessed-start",
    threshold: 1,
    title: "بداية مباركة",
    description: "أتممت أول رباعية بنجاح",
  },
  {
    id: "companion-of-good",
    threshold: 3,
    title: "رفيق الخير",
    description: "أتممت ٣ رباعيات مع إخوانك",
  },
  {
    id: "foremost-in-good",
    threshold: 5,
    title: "سبّاق للخيرات",
    description: "أتممت ٥ رباعيات مكتملة",
  },
  {
    id: "role-model",
    threshold: 10,
    title: "قدوة في الخير",
    description: "أتممت ١٠ رباعيات مكتملة",
  },
] as const;

export function getMilestoneProgress(completedCount: number): MilestoneProgress {
  const safeCount = Number.isFinite(completedCount)
    ? Math.max(0, Math.floor(completedCount))
    : 0;

  const unlocked = MILESTONES.filter((m) => safeCount >= m.threshold);
  const current = unlocked.length > 0 ? unlocked[unlocked.length - 1] : null;
  const next = MILESTONES.find((m) => safeCount < m.threshold) ?? null;
  const remaining = next ? Math.max(0, next.threshold - safeCount) : 0;
  const progressPercent = next
    ? Math.min(100, Math.round((safeCount / next.threshold) * 100))
    : 100;

  return {
    unlocked,
    current,
    next,
    remaining,
    progressPercent,
  };
}
