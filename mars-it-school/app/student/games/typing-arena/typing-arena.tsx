'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Activity, ArrowLeft, BookOpen, Check, ChevronRight, Code2, Crosshair, Flag, Gauge,
  Keyboard, LockKeyhole, Maximize2, Minimize2, Orbit, Radio, Rocket, RotateCcw, Timer, Trophy, Zap,
} from 'lucide-react';
import type { typingOverview, startTypingRun, finishTypingRun } from '@/lib/typing-arena';
import {
  botWpm, codeLabels, codeLanguages, dailyTarget, difficulties, difficultyLabels, drills, durations, emptyTyping, erase,
  finiteModes, languageLabels, languages, modeLabels, modes, normalizeTyping, normalizeTypingConfig, stages, typeCharacter,
  typingMetrics, type TypingConfig, type TypingEvent, type TypingState,
} from '@/lib/typing-rules';
import styles from './arena.module.css';

type Overview = Awaited<ReturnType<typeof typingOverview>>;
type Run = Awaited<ReturnType<typeof startTypingRun>>;
type Result = Awaited<ReturnType<typeof finishTypingRun>>;
const modeIcons = { words: Keyboard, code: Code2, course: BookOpen, stages: Orbit, race: Rocket, daily: Flag };
const clock = (ms: number) => {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
};

async function arenaRequest<T>(body: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/student/typing', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'So‘rov bajarilmadi.');
  return result;
}

function Choice<T extends string | number>({ label, values, value, name, onChange, format }: {
  label: string; values: readonly T[]; value: T; name: string; onChange: (value: T) => void; format: (value: T) => string;
}) {
  return <fieldset className={styles.choice}>
    <legend>{label}</legend><div>{values.map(option => <label key={option}>
      <input type="radio" name={name} checked={value === option} onChange={() => onChange(option)} /><span>{format(option)}</span>
    </label>)}</div>
  </fieldset>;
}

function MissionMap({ config, cleared, onChange }: { config: TypingConfig; cleared: number[]; onChange: (stage: number) => void }) {
  return <section className={styles.panel}>
    <div className={styles.panelHeading}><div><h2><Orbit size={18} /> Kosmik xarita</h2><p>Keyingi manzilga o‘tish uchun WPM va aniqlik rekordini bajaring.</p></div>
      <strong>{cleared.length} / 8</strong></div>
    <div className={styles.map}>
      {stages.map((stage, index) => {
        const number = index + 1, done = cleared.includes(number), locked = index > 0 && !cleared.includes(index);
        return <button type="button" key={stage.name} disabled={locked} aria-pressed={config.stage === number}
          style={{ '--planet': stage.tone } as CSSProperties} onClick={() => onChange(number)}>
          <span className={styles.planet}>{locked ? <LockKeyhole size={14} /> : done ? <Check size={17} /> : String(number).padStart(2, '0')}</span>
          <strong>{stage.name}</strong><small>{stage.wpm} WPM · {stage.accuracy}%</small>
        </button>;
      })}
    </div>
  </section>;
}

function Scoreboard({ overview, mode }: { overview: Overview; mode: TypingConfig['mode'] }) {
  return <aside className={styles.side}>
    <section className={styles.panel}>
      <div className={styles.panelHeading}><h2><Zap size={18} /> Shaxsiy rekord</h2></div>
      {overview.best ? <div className={styles.record}><strong>{overview.best.wpm}<span> WPM</span></strong><span>{overview.best.accuracy}% aniqlik</span></div>
        : <p className={styles.empty}>Bu sozlamada hali rekord yo‘q.</p>}
    </section>
    <section className={styles.panel}>
      <div className={styles.panelHeading}><h2><Trophy size={18} /> Top 10</h2><span>{mode === 'daily' ? 'Bugun' : 'Tanlangan rejim'}</span></div>
      {overview.leaders.length ? <ol className={styles.leaders}>{overview.leaders.map((row, index) => <li key={index} data-self={row.self}>
        <span>{String(index + 1).padStart(2, '0')}</span><b>{row.name}</b><strong>{row.wpm}<small> WPM</small></strong>
      </li>)}</ol> : <p className={styles.empty}>Bu sozlamadagi birinchi natija sizniki bo‘lishi mumkin.</p>}
    </section>
    {overview.recent.length > 0 && <section className={styles.panel}>
      <div className={styles.panelHeading}><h2><Activity size={18} /> Oxirgi o‘yinlar</h2></div>
      <ul className={styles.recent}>{overview.recent.map(row => <li key={row.id}><span>{modeLabels[row.mode as TypingConfig['mode']]}</span>
        <strong>{row.wpm ?? 0} WPM</strong></li>)}</ul>
    </section>}
  </aside>;
}

function RaceTrack({ correct, promptLength, elapsed, difficulty }: {
  correct: number; promptLength: number; elapsed: number; difficulty: TypingConfig['difficulty'];
}) {
  const botCorrect = Math.min(promptLength, Math.floor(botWpm[difficulty] * elapsed / 12_000));
  return <div className={styles.race} aria-label="Bot bilan poyga holati">
    {[{ name: 'Siz', count: correct }, { name: 'Bot', count: botCorrect }].map((lane, index) => {
      const share = Math.min(100, Math.round(lane.count / promptLength * 100));
      return <div className={styles.lane} data-bot={index === 1} key={lane.name}>
        <strong>{lane.name}</strong><div className={styles.track}><div style={{ width: `${share}%` }} /><Rocket size={18} style={{ left: `calc(${share}% - ${share * 0.18}px)` }} aria-hidden="true" /></div><span>{share}%</span>
      </div>;
    })}
  </div>;
}

function Prompt({ prompt, typed, code, viewport }: {
  prompt: string; typed: string; code: boolean; viewport: React.RefObject<HTMLDivElement | null>;
}) {
  // Render the current neighborhood so long timed sessions do not rebuild thousands of elements.
  let start = Math.max(0, typed.length - 155);
  if (start) {
    while (start < typed.length && !/\s/.test(prompt[start - 1])) start++;
  }
  const end = Math.min(prompt.length, typed.length + 410);
  const groups = prompt.slice(start, end).matchAll(/\s+|[^\s]+/g);
  return <div ref={viewport} className={styles.prompt} data-code={code} aria-hidden="true">
    {[...groups].map(group => {
      const index = start + group.index;
      const contents = Array.from(group[0], (char, offset) => {
        const position = index + offset;
        const state = position === typed.length ? 'cursor' : position > typed.length ? 'next' : char === typed[position] ? 'correct' : 'wrong';
        return <span key={position} data-position={position} data-char={state}>
          {char === '\n' ? <><span className={styles.enterMark}>↵</span>{'\n'}</> : char}
        </span>;
      });
      return /^\s/.test(group[0]) ? <span key={index}>{contents}</span> : <span key={index} className={styles.promptWord}>{contents}</span>;
    })}
  </div>;
}

export function TypingArena({ initialConfig, initialOverview }: { initialConfig: TypingConfig; initialOverview: Overview }) {
  const [config, setConfig] = useState(initialConfig);
  const [overview, setOverview] = useState(initialOverview);
  const [run, setRun] = useState<Run | null>(null);
  const [typing, setTyping] = useState<TypingState>(emptyTyping);
  const [elapsed, setElapsed] = useState(-3_000);
  const [samples, setSamples] = useState<number[]>([]);
  const [result, setResult] = useState<Result>();
  const [status, setStatus] = useState<'idle' | 'starting' | 'playing' | 'saving' | 'result' | 'failed'>('idle');
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [full, setFull] = useState(false);
  const surface = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const events = useRef<TypingEvent[]>([]);
  const state = useRef<TypingState>(emptyTyping);
  const localStart = useRef(0);
  const saving = useRef(false);
  const startedFocus = useRef(false);
  const graphSecond = useRef(-1);

  useEffect(() => {
    const request = new AbortController();
    arenaRequest<Overview>({ action: 'overview', config }, request.signal).then(setOverview).catch(() => undefined);
    return () => request.abort();
  }, [config, revision]);

  useEffect(() => {
    const sync = () => setFull(document.fullscreenElement === surface.current);
    document.addEventListener('fullscreenchange', sync);
    return () => document.removeEventListener('fullscreenchange', sync);
  }, []);

  const active = run?.config ?? config;
  const code = active.mode === 'code';
  const remaining = active.duration * 1_000 - Math.max(0, elapsed);
  const metrics = result ?? typingMetrics(typing, Math.max(0, elapsed));

  async function start() {
    setError('');
    setStatus('starting');
    try {
      const game = await arenaRequest<Run>({ action: 'start', config });
      localStart.current = performance.now() + (game.startsAt - game.serverNow);
      events.current = [];
      state.current = emptyTyping;
      startedFocus.current = false;
      graphSecond.current = -1;
      setRun(game);
      setTyping(emptyTyping);
      setElapsed(game.serverNow - game.startsAt);
      setSamples([]);
      setResult(undefined);
      setStatus('playing');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'O‘yin boshlanmadi.');
      setStatus(run ? 'result' : 'idle');
    }
  }

  const finish = useCallback(async (game: Run) => {
    if (saving.current) return;
    saving.current = true;
    setStatus('saving');
    setError('');
    try {
      const score = await arenaRequest<Result>({ action: 'finish', id: game.id, events: events.current });
      setResult(score);
      setStatus('result');
      setRevision(value => value + 1);
    } catch (problem) {
      setStatus('failed');
      setError(problem instanceof Error ? problem.message : 'Natija saqlanmadi.');
    } finally {
      saving.current = false;
    }
  }, []);

  useEffect(() => {
    if (!run || status !== 'playing') return;
    const max = run.config.duration * 1_000;
    const interval = window.setInterval(() => {
      const time = performance.now() - localStart.current;
      setElapsed(Math.min(max, time));
      if (time >= 0 && !startedFocus.current) { startedFocus.current = true; input.current?.focus({ preventScroll: true }); }
      const second = Math.floor(time / 1_000);
      if (second > graphSecond.current) {
        graphSecond.current = second;
        setSamples(values => [...values.slice(-19), typingMetrics(state.current, time).wpm]);
      }
      if (time >= max) void finish(run);
    }, 90);
    return () => window.clearInterval(interval);
  }, [finish, run, status]);

  useEffect(() => {
    const current = viewport.current?.querySelector<HTMLElement>('[data-char="cursor"]');
    const frame = viewport.current;
    if (!current || !frame) return;
    const offset = current.offsetTop;
    if (offset < frame.scrollTop || offset + 25 > frame.scrollTop + frame.clientHeight - 15) {
      frame.scrollTop = Math.max(0, offset - 30);
    }
  }, [typing.text]);

  function enter(value: string) {
    if (!run || !input.current) return;
    const ms = Math.max(0, Math.round(performance.now() - localStart.current));
    if (status !== 'playing' || performance.now() < localStart.current || ms >= run.config.duration * 1_000) {
      input.current.value = state.current.text;
      return;
    }
    const next = normalizeTyping(value);
    const old = state.current.text;
    let same = 0;
    while (same < old.length && same < next.length && old[same] === next[same]) same++;
    const appended = Array.from(next.slice(same));
    if (appended.length > 8) { input.current.value = old; return; }
    const keys = [...Array.from({ length: old.length - same }, () => erase), ...appended];
    // Keep long mobile deletions responsive without accepting unbounded input.
    if (keys.length > 28 || events.current.length + keys.length > 4_000) { input.current.value = old; return; }
    for (const key of keys) {
      if (key !== erase && key.length !== 1) continue;
      const update = typeCharacter(state.current, run.prompt, key);
      if (update === state.current) continue;
      events.current.push([ms, key]);
      state.current = update;
      if (finiteModes.includes(run.config.mode) && update.text === run.prompt) break;
    }
    input.current.value = state.current.text;
    setTyping(state.current);
    if (finiteModes.includes(run.config.mode) && state.current.text === run.prompt) {
      setElapsed(ms);
      void finish(run);
    }
  }

  function indent() {
    const pending = run?.prompt.slice(state.current.text.length).match(/^ {1,4}/)?.[0] ?? '  ';
    enter(state.current.text + pending);
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await surface.current?.requestFullscreen?.();
    } catch { /* The arena already occupies the viewport when fullscreen is unavailable. */ }
  }

  const choose = (partial: Partial<TypingConfig>) => setConfig(value => normalizeTypingConfig({ ...value, ...partial }));
  const visibleMode = modeLabels[active.mode];
  const sampleMax = Math.max(25, ...samples);

  return <div className={styles.arena} ref={surface}>
    <div className={styles.wrap}>
      <header className={styles.top}>
        <Link className={styles.back} href="/student/games"><ArrowLeft size={18} /> O‘yin-kulgi</Link>
        <span className={styles.brand}><Orbit size={20} /> <strong>MARS</strong><span>Typing Arena</span></span>
        <button className={styles.iconButton} type="button" onClick={() => void toggleFullscreen()} aria-label={full ? 'To‘liq ekrandan chiqish' : 'To‘liq ekranga o‘tish'}>
          {full ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>
      </header>

      {!run ? <div className={styles.columns}>
        <div className={styles.main}>
          <section className={styles.hero}>
            <div><p className={styles.eyebrow}><Radio size={15} /> MARS IT SCHOOL</p>
              <h1>Typing <em>Arena</em></h1><p>Klaviaturani egallang, tezligingizni sinang va kosmik xaritada yo‘l oching.</p>
            </div>
          </section>
          <nav className={styles.modes} aria-label="O‘yin rejimi">
            {modes.map(mode => { const Icon = modeIcons[mode]; return <button key={mode} type="button" aria-pressed={config.mode === mode}
              onClick={() => choose({ mode })}><Icon size={18} />{modeLabels[mode]}</button>; })}
          </nav>
          {config.mode === 'stages' && <MissionMap config={config} cleared={overview.stages} onChange={stage => choose({ stage })} />}
          {config.mode === 'course' && <section className={styles.panel}>
            <div className={styles.panelHeading}><h2><BookOpen size={18} /> Klaviatura darslari</h2></div>
            <div className={styles.drills}>{drills.map((name, index) => <button type="button" key={name}
              aria-pressed={config.drill === index + 1} onClick={() => choose({ drill: index + 1 })}>
              {overview.drills.includes(index + 1) ? <Check size={17} /> : <Keyboard size={17} />}{name}
            </button>)}</div>
          </section>}
          <section className={styles.panel}>
            <div className={styles.panelHeading}><h2><Crosshair size={18} /> {modeLabels[config.mode]}</h2></div>
            {config.mode === 'daily' ? <p className={styles.help}>Bugungi matn hamma uchun bir xil: o‘zbekcha, 30 soniya, o‘rta qiyinlik.
              {dailyTarget.wpm} WPM va {dailyTarget.accuracy}% aniqlik kunlik 3-topshiriqni bajaradi.</p> :
              <div className={styles.settings}>
                {config.mode === 'code' ? <Choice label="Dasturlash tili" name="code" values={codeLanguages} value={config.code}
                  onChange={code => choose({ code })} format={value => codeLabels[value]} />
                  : <Choice label="Til" name="language" values={languages} value={config.language}
                    onChange={language => choose({ language })} format={value => languageLabels[value]} />}
                <Choice label="Vaqt" name="duration" values={durations} value={config.duration}
                  onChange={duration => choose({ duration })} format={value => `${value}s`} />
                <Choice label="Qiyinlik" name="difficulty" values={difficulties} value={config.difficulty}
                  onChange={difficulty => choose({ difficulty })} format={value => difficultyLabels[value]} />
              </div>}
            {config.mode === 'race' && <p className={styles.help}>Bot tezligi {botWpm[config.difficulty]} WPM. Marra tomon to‘g‘ri yozilgan belgilar bilan siljiysiz.</p>}
            {config.mode === 'course' && <p className={styles.help}>Qatorning tugmalarini mashq qiling. Darsni yakunlash uchun matnni kamida 85% aniqlik bilan tugating.</p>}
            {error && <p className={styles.error} role="alert">{error}</p>}
            <div className={styles.launch}><button type="button" className={styles.primary} disabled={status === 'starting'}
              onClick={() => void start()}><Rocket size={19} /> {status === 'starting' ? 'Tayyorlanmoqda…' : 'Boshlash'} <ChevronRight size={18} /></button></div>
          </section>
        </div>
        <Scoreboard overview={overview} mode={config.mode} />
      </div> : <div className={styles.columns}>
        <div className={styles.main}>
          <section className={styles.playHeader}><div><p className={styles.eyebrow}>{visibleMode}</p><h1>{run.config.mode === 'stages'
            ? stages[run.config.stage - 1].name : run.config.mode === 'course' ? drills[run.config.drill - 1] : 'Typing Arena'}</h1></div>
            <button type="button" className={styles.secondary} disabled={status === 'saving' || status === 'starting'}
              onClick={() => { setRun(null); setError(''); setStatus('idle'); }}>Sozlamalarga qaytish</button>
          </section>

          <div className={styles.metrics}>
            <div><span><Gauge size={17} /> Tezlik</span><strong>{metrics.wpm}<small> WPM</small></strong></div>
            <div><span><Crosshair size={17} /> Aniqlik</span><strong>{metrics.accuracy}%</strong></div>
            <div><span><Keyboard size={17} /> Xatolar</span><strong>{metrics.errors}</strong></div>
            <div data-urgent={remaining <= 5_000}><span><Timer size={17} /> Vaqt</span><strong>{clock(remaining)}</strong></div>
          </div>

          {run.config.mode === 'race' && <RaceTrack correct={metrics.correct ?? 0} elapsed={Math.max(0, elapsed)}
            promptLength={run.prompt.length} difficulty={run.config.difficulty} />}
          <section className={styles.playPanel}>
            <div className={styles.panelHeading}><h2><Keyboard size={18} /> Yozish maydoni</h2>
              <span>{code ? codeLabels[run.config.code] : languageLabels[run.config.language]} · {difficultyLabels[run.config.difficulty]}</span></div>
            <div className={styles.playField} data-running={status === 'playing' && elapsed >= 0}>
              <Prompt prompt={run.prompt} typed={typing.text} code={code} viewport={viewport} />
              <textarea ref={input} className={styles.capture} aria-label="Mashq matnini kiriting"
                aria-describedby="typing-help typing-target" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                disabled={status !== 'playing'} onPaste={event => event.preventDefault()} onDrop={event => event.preventDefault()}
                onFocus={event => event.currentTarget.setSelectionRange(state.current.text.length, state.current.text.length)}
                onChange={event => { if (!(event.nativeEvent as InputEvent).isComposing) enter(event.currentTarget.value); }}
                onCompositionEnd={event => enter(event.currentTarget.value)}
                onKeyDown={event => {
                  if (event.key === 'Escape') event.currentTarget.blur();
                  if (event.key === 'Tab' && code && !event.shiftKey) { event.preventDefault(); indent(); }
                }} />
              {status === 'playing' && elapsed < 0 && <div className={styles.countdown} aria-live="polite"><strong>{Math.ceil(-elapsed / 1000)}</strong><span>Tayyorlaning</span></div>}
            </div>
            <div className={styles.playFooter}>
              <p id="typing-help">Matn ustiga bosing va belgilarni ko‘rsatilgan tartibda yozing.{code && ' ↵ — yangi qator, Esc — maydondan chiqish.'}</p>
              <p id="typing-target" className={styles.srOnly}>{run.prompt.slice(typing.text.length, typing.text.length + 160)}</p>
              {code && <button type="button" className={styles.secondary} disabled={status !== 'playing' || elapsed < 0}
                onClick={() => { indent(); input.current?.focus(); }}>Tab</button>}
            </div>
          </section>
          <section className={styles.panel}>
            <div className={styles.panelHeading}><h2><Activity size={18} /> Jonli tezlik</h2></div>
            <div className={styles.graph} aria-label="Soniyalar bo‘yicha WPM">{samples.length ? samples.map((sample, index) =>
              <span key={index} title={`${sample} WPM`} style={{ height: `${Math.max(4, sample * 100 / sampleMax)}%` }} />) : <p>Mashq boshlangach, tezlik shu yerda ko‘rinadi.</p>}</div>
          </section>
          {status === 'saving' && <p role="status">Natija saqlanmoqda…</p>}
          {error && <p className={styles.error} role="alert">{error}</p>}
          {status === 'failed' && <button type="button" className={styles.secondary} onClick={() => void finish(run)}>Natijani qayta saqlash</button>}
          {result && <section className={styles.result} aria-live="polite">
            <Trophy size={24} /><div><h2>Natija saqlandi</h2>
              {run.config.mode === 'race' && <p>{result.raceResult === 'win' ? 'Siz botdan o‘tdingiz.' : result.raceResult === 'tie' ? 'Poyga durang tugadi.' : 'Bot oldinga chiqdi.'}</p>}
              {run.config.mode === 'stages' && <p>{result.passed ? run.config.stage === stages.length ? 'Barcha bosqichlar yakunlandi.' : 'Keyingi bosqich ochildi.'
                : 'Bosqich uchun belgilangan WPM, aniqlik va matnning kamida 90 foizini bajaring.'}</p>}
              {run.config.mode === 'course' && <p>{result.passed ? 'Klaviatura darsi bajarildi.' : 'Darsni tugatish uchun butun matnni kamida 85% aniqlik bilan yozing.'}</p>}
              {result.dailyCoins > 0 && <p>Kunlik topshiriq bajarildi. +{result.dailyCoins} Coin.</p>}
              <p>{result.correct} ta to‘g‘ri belgi</p></div>
            <button className={styles.primary} type="button" disabled={status === 'starting'} onClick={() => void start()}><RotateCcw size={17} /> Qayta o‘ynash</button>
          </section>}
        </div>
        <Scoreboard overview={overview} mode={config.mode} />
      </div>}
    </div>
  </div>;
}
