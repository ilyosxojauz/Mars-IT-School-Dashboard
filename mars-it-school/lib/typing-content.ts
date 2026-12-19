import { normalizeTyping, stages, type TypingConfig } from './typing-rules.ts';

const banks = {
  uz: {
    easy: 'oy kun suv nur yer gul bog‘ nom uy yo‘l tog‘ olma bola dala kitob qalam dars ko‘l oyna non qush',
    medium: 'sayyora yulduz maktab kutubxona yomg‘ir bulut quvonch bog‘bon dastur parvoz olam kosmos koinot xotira tadqiqot shahar sayohat to‘lqin',
    hard: 'mas’uliyat mustaqillik qiziqarlilik muvaffaqiyat muvozanat yaratuvchanlik o‘lchovchanlik g‘ayratlilik zamonaviylashtirish koinotshunoslik takomillashtirish jarayonlashtirish',
  },
  en: {
    easy: 'sun map sky moon blue wave leaf room sand book rain hill star road path lake fish bird light home',
    medium: 'orbit crystal meteor planet shadow garden signal shuttle horizon compass rocket silence journey archive keyboard circuit launch station',
    hard: 'observatory interstellar constellation astrophysics magnetosphere navigation gravitational acceleration transformation telecommunications hypersensitivity synchronization',
  },
  ru: {
    easy: 'мир дом луч кот лес сад снег шаг путь река дождь лист поле хлеб небо гора лампа звезда книга стол',
    medium: 'орбита планета ракета станция сигнал скорость комета горизонт космос спутник прибор журнал дорога экипаж корабль капсула клавиша',
    hard: 'обсерватория гравитационный межпланетный электромагнитный телекоммуникации последовательность экспериментатор фоточувствительность программирование синхронизация',
  },
} as const;

const drillsByLanguage = {
  uz: ['asdf jkl;', 'qwer uiop', 'zxcv nm,.', '1234 7890 ? !'],
  en: ['asdf jkl;', 'qwer uiop', 'zxcv nm,.', '1234 7890 ? !'],
  ru: ['фыва олдж', 'йцук гшщз', 'ячсм тьбю', '1234 7890 ? !'],
} as const;

const snippets = {
  python: [
    'def launch(name):\n    return "Ready: " + name\n\ncrew = ["Ada", "Lin"]\nfor pilot in crew:\n    print(launch(pilot))',
    'def orbit(points):\n    total = 0\n    for point in points:\n        total += point\n    return total / len(points)\n\nprint(orbit([3, 8, 13]))',
    'def signal(data):\n    return {key: value for key, value in data.items() if value > 0}\n\npacket = {"ion": 3, "dust": 0}\nprint(signal(packet))',
  ],
  javascript: [
    'const crew = ["Ada", "Lin"];\nfor (const pilot of crew) {\n  console.log("Ready: " + pilot);\n}',
    'function orbit(altitudes) {\n  const total = altitudes.reduce((sum, km) => sum + km, 0);\n  return total / altitudes.length;\n}\n\nconsole.log(orbit([300, 410, 520]));',
    'const readings = [{ ion: 3 }, { ion: 0 }, { ion: 7 }];\nconst active = readings.filter(({ ion }) => ion > 0);\nconst score = active.map(({ ion }) => ion ** 2).join(", ");\nconsole.log(score);',
  ],
  html: [
    '<section>\n  <h2>Orbital Station</h2>\n  <p>Signal received.</p>\n</section>',
    '<article class="mission">\n  <h2>Exploration Log</h2>\n  <time datetime="2026-12-16">16 December</time>\n  <a href="/missions">Open log</a>\n</article>',
    '<details class="telemetry">\n  <summary>Orbital telemetry</summary>\n  <label for="energy">Energy</label>\n  <meter id="energy" min="0" max="100" value="82">82%</meter>\n</details>',
  ],
} as const;

export function createTypingPrompt(config: TypingConfig, seed: string) {
  let state = 2166136261;
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
  const random = (size: number) => {
    state = Math.imul(state, 1664525) + 1013904223 | 0;
    return (state >>> 0) % size;
  };
  if (config.mode === 'course') {
    const keys = drillsByLanguage[config.language][config.drill - 1].replaceAll(' ', '');
    const repetitions = config.difficulty === 'easy' ? 6 : config.difficulty === 'medium' ? 9 : 12;
    return Array.from({ length: repetitions }, (_, index) => {
      if (index < 2) return keys;
      return Array.from({ length: 5 }, () => keys[random(keys.length)]).join('');
    }).join(' ');
  }
  if (config.mode === 'code') {
    const patterns = snippets[config.code];
    const difficulty = ['easy', 'medium', 'hard'].indexOf(config.difficulty);
    // Include the higher-complexity pattern first when it is selected.
    const first = patterns[difficulty];
    return [first, ...Array.from({ length: 29 }, () => patterns[random(difficulty + 1)])].join('\n\n');
  }
  const words = banks[config.language][config.difficulty].split(' ');
  const stage = stages[config.stage - 1];
  const count = config.mode === 'stages' ? Math.max(5, Math.min(stage.size, Math.ceil(stage.wpm * config.duration / 60) + 4))
    : config.mode === 'race' ? Math.max(9, Math.round(config.duration / 2.5)) : 800;
  let previous = -1;
  return normalizeTyping(Array.from({ length: count }, (_, index) => {
    const draw = random(words.length);
    const next = draw === previous ? (draw + 1) % words.length : draw;
    previous = next;
    const word = words[next];
    if (config.difficulty !== 'hard') return word;
    if (index % 11 === 10) return word + '.';
    if (index % 7 === 0) return word.charAt(0).toUpperCase() + word.slice(1);
    return index % 5 === 4 ? word + ',' : word;
  }).join(' '));
}
