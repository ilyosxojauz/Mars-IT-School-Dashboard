export const modes = ['words', 'code', 'course', 'stages', 'race', 'daily'] as const;
export const languages = ['uz', 'en', 'ru'] as const;
export const difficulties = ['easy', 'medium', 'hard'] as const;
export const codeLanguages = ['python', 'javascript', 'html'] as const;
export const durations = [15, 30, 60, 120] as const;

export type TypingMode = typeof modes[number];
export type TypingLanguage = typeof languages[number];
export type Difficulty = typeof difficulties[number];
export type CodeLanguage = typeof codeLanguages[number];
export type Duration = typeof durations[number];
export type TypingConfig = {
  mode: TypingMode; language: TypingLanguage; difficulty: Difficulty; duration: Duration;
  code: CodeLanguage; stage: number; drill: number;
};

export const defaultTypingConfig: TypingConfig = {
  mode: 'words', language: 'uz', difficulty: 'medium', duration: 30, code: 'javascript', stage: 1, drill: 1,
};
export const dailyTypingConfig: TypingConfig = { ...defaultTypingConfig, mode: 'daily' };
export const modeLabels: Record<TypingMode, string> = {
  words: 'So‘zlar', code: 'Dasturlash kodi', course: 'Klaviatura kursi',
  stages: 'Bosqichlar', race: 'Poyga', daily: 'Kunlik musobaqa',
};
export const languageLabels = { uz: 'O‘zbek', en: 'Ingliz', ru: 'Rus' } as const;
export const codeLabels = { python: 'Python', javascript: 'JavaScript', html: 'HTML' } as const;
export const difficultyLabels = { easy: 'Oson', medium: 'O‘rta', hard: 'Qiyin' } as const;
export const botWpm = { easy: 19, medium: 30, hard: 46 } as const;
export const dailyTarget = { wpm: 10, accuracy: 80, slot: 2 } as const;
export const stages = [
  { name: 'Uchish maydoni', wpm: 8, accuracy: 75, size: 11, tone: '#68efbc' },
  { name: 'Kumush orbita', wpm: 12, accuracy: 78, size: 14, tone: '#bdd7f8' },
  { name: 'Chang halqasi', wpm: 16, accuracy: 81, size: 18, tone: '#f8ba7b' },
  { name: 'Ko‘k yo‘ldosh', wpm: 20, accuracy: 84, size: 22, tone: '#84c9ff' },
  { name: 'Qizil vodiy', wpm: 24, accuracy: 87, size: 26, tone: '#ff9a8f' },
  { name: 'Muzli kometa', wpm: 29, accuracy: 90, size: 31, tone: '#a3e9fc' },
  { name: 'Sokin tumanlik', wpm: 34, accuracy: 92, size: 37, tone: '#c3a4ff' },
  { name: 'Uzoq yulduz', wpm: 40, accuracy: 95, size: 45, tone: '#ffcf76' },
] as const;

export const drills = ['Markaziy qator', 'Yuqori qator', 'Pastki qator', 'Raqam va belgilar'] as const;
export const finiteModes: readonly TypingMode[] = ['course', 'stages', 'race'];
export const erase = 'Backspace';
export type TypingEvent = readonly [ms: number, character: string];

export type TypingState = { text: string; correct: number; attempts: number; errors: number };
export const emptyTyping: TypingState = { text: '', correct: 0, attempts: 0, errors: 0 };
export const normalizeTyping = (value: string) => value.replace(/[‘’ʻʼ]/g, "'").replace(/\r\n?/g, '\n');

export function typeCharacter(state: TypingState, prompt: string, key: string): TypingState {
  const index = state.text.length;
  if (key === erase) {
    if (!index) return state;
    return { ...state, text: state.text.slice(0, -1), correct: state.correct - Number(state.text[index - 1] === prompt[index - 1]) };
  }
  if (index >= prompt.length) return state;
  const character = normalizeTyping(key);
  const correct = character === prompt[index];
  return {
    text: state.text + character, correct: state.correct + Number(correct), attempts: state.attempts + 1,
    errors: state.errors + Number(!correct),
  };
}

export function typingMetrics(state: TypingState, elapsedMs: number) {
  return {
    wpm: Math.round(state.correct * 12_000 / Math.max(elapsedMs, 1_000)),
    accuracy: state.attempts ? Math.round((state.attempts - state.errors) * 100 / state.attempts) : 100,
    errors: state.errors, correct: state.correct,
  };
}

export function normalizeTypingConfig(config: TypingConfig) {
  return config.mode === 'daily' ? dailyTypingConfig : config;
}

export function typingScope(config: TypingConfig, date: string) {
  if (config.mode === 'daily') return `daily:${date}`;
  const content = config.mode === 'code' ? config.code : config.language;
  const step = config.mode === 'stages' ? config.stage : config.mode === 'course' ? config.drill : 0;
  return [config.mode, content, config.difficulty, config.duration, step].join(':');
}
