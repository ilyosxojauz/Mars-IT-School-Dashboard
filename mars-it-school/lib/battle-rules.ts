export const battleCategories = ['Frontend', 'Backend', 'Python', 'JavaScript', 'Beginner'] as const;
export const battleDifficulties = ['easy', 'medium', 'hard'] as const;
export const battleSizes = [2, 3, 4, 6, 8] as const;
export const battleEmotes = { rocket: '🚀', spark: '✨', clap: '👏', gg: '🤝' } as const;
export const battleDifficultyLabels = { easy: 'Oson', medium: 'O‘rta', hard: 'Qiyin' };
export type BattleCategory = typeof battleCategories[number];
export type BattleDifficulty = typeof battleDifficulties[number];
export type BattleEmote = keyof typeof battleEmotes;
export const battleTiming = { countdown: 3_000, answer: 10_000, reveal: 2_500, rounds: 4, lobby: 20 * 60_000 } as const;
export const battleRoundMs = battleTiming.answer + battleTiming.reveal;
export const battleDurationMs = battleRoundMs * battleTiming.rounds;
export const battleRewards = { win: 25, draw: 15, loss: 8 } as const;

export function phaseAt(startAt: number, now: number) {
  const elapsed = now - startAt;
  if (elapsed < 0) return { phase: 'countdown', round: 0, until: startAt } as const;
  if (elapsed >= battleDurationMs) return { phase: 'finished', round: battleTiming.rounds - 1, until: startAt + battleDurationMs } as const;
  const round = Math.floor(elapsed / battleRoundMs);
  const start = startAt + round * battleRoundMs;
  return now < start + battleTiming.answer ? { phase: 'question', round, until: start + battleTiming.answer } as const
    : { phase: 'reveal', round, until: start + battleRoundMs } as const;
}

export function answerPoints(ms: number) {
  return 100 + Math.floor(50 * Math.max(0, 1 - ms / battleTiming.answer));
}
