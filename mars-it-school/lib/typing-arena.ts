import { randomInt,randomUUID } from 'node:crypto';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { MutationError } from './mutations.ts';
import { awardDailySlot } from './gamification.ts';
import { createTypingPrompt } from './typing-content.ts';
import { lockTypingDay, type TypingExercise } from './game-content.ts';
import {
  botWpm, dailyTarget, emptyTyping, finiteModes, normalizeTypingConfig, stages, typeCharacter, typingMetrics,
  typingScope, type Difficulty, type TypingConfig, type TypingEvent, type TypingMode,
} from './typing-rules.ts';

const scoreSelect = {
  id: true, mode: true, stage: true, drill: true, wpm: true, accuracy: true, errors: true, correct: true,
  elapsedMs: true, passed: true, raceResult: true, dailyCoins: true, finishedAt: true,
} as const;

export async function typingOverview(studentId: string, settings: TypingConfig) {
  const config = normalizeTypingConfig(settings);
  const date = today();
  const scope = typingScope(config, date);
  const db = getPrisma();
  const where = { studentId, finishedAt: { not: null } };
  const orderBy = [{ wpm: 'desc' }, { accuracy: 'desc' }, { errors: 'asc' }, { finishedAt: 'asc' }] as const;
  const [best, recent, milestones, leaders] = await Promise.all([
    db.typingRun.findFirst({ where: { ...where, scope, wpm: { gt: 0 } }, orderBy: [...orderBy], select: scoreSelect }),
    db.typingRun.findMany({ where, orderBy: { finishedAt: 'desc' }, take: 6, select: scoreSelect }),
    db.typingRun.findMany({ where: { ...where, passed: true, OR: [
      { mode: 'stages' }, { mode: 'course', scope: { startsWith: `course:${config.language}:` } },
    ] },
      distinct: ['mode', 'stage', 'drill'], select: { mode: true, stage: true, drill: true } }),
    db.$queryRaw<{ id: string; firstName: string; lastName: string; wpm: number; accuracy: number }[]>`
      SELECT s.id, s."firstName", s."lastName", leader.wpm, leader.accuracy
      FROM (
        SELECT DISTINCT ON ("studentId") "studentId", wpm, accuracy, errors, "finishedAt"
        FROM "TypingRun" WHERE scope = ${scope} AND "finishedAt" IS NOT NULL AND wpm > 0
        ORDER BY "studentId", wpm DESC, accuracy DESC, errors ASC, "finishedAt" ASC
      ) leader JOIN "Student" s ON s.id = leader."studentId"
      ORDER BY leader.wpm DESC, leader.accuracy DESC, leader.errors ASC, leader."finishedAt" ASC, s.id ASC LIMIT 10
    `,
  ]);
  return {
    best, recent, leaders: leaders.map(row => ({ name: `${row.firstName} ${row.lastName}`, wpm: row.wpm, accuracy: row.accuracy, self: row.id === studentId })),
    stages: milestones.flatMap(row => row.stage === null ? [] : [row.stage]),
    drills: milestones.flatMap(row => row.drill === null ? [] : [row.drill]),
  };
}

export async function startTypingRun(studentId: string, settings: TypingConfig) {
  const db = getPrisma();
  const config = normalizeTypingConfig(settings);
  const date = today();
  if (config.mode === 'stages' && config.stage > 1 && !await db.typingRun.findFirst({
    where: { studentId, mode: 'stages', stage: config.stage - 1, passed: true }, select: { id: true },
  })) throw new MutationError('Avval oldingi bosqichni yakunlang.', 403);
  const open = await db.typingRun.count({
    where: { studentId, finishedAt: null, startedAt: { gt: new Date(Date.now() - 5 * 60_000) } },
  });
  if (open >= 30) throw new MutationError('Juda ko‘p o‘yin boshlandi. Biroz kuting.', 429);
  const seed = config.mode === 'daily' ? date : randomUUID();
  return db.$transaction(async tx=>{
  if(config.mode==='daily')await lockTypingDay(tx,date);
  const prior=config.mode==='daily'?await tx.typingRun.findFirst({where:{dailyDate:date},
    orderBy:{startedAt:'asc'},select:{prompt:true}}):null;
  const options=prior?[]:await tx.gameContent.findMany({where:{kind:'typing',AND:[
    {data:{path:['enabled'],equals:true}},{data:{path:['mode'],equals:config.mode}},
    ...(config.mode==='daily'?[{data:{path:['date'],equals:date}}]:[
      {data:{path:['difficulty'],equals:config.difficulty}},
      config.mode==='code'?{data:{path:['code'],equals:config.code}}:{data:{path:['language'],equals:config.language}},
      ...(config.mode==='course'||config.mode==='stages'?[{data:{path:['step'],equals:config.mode==='course'?config.drill:config.stage}}]:[]),
    ]),
  ]},orderBy:{key:'asc'},select:{data:true}});
  const exercise=options.length?options[randomInt(options.length)].data as TypingExercise:null;
  const prompt=prior?.prompt??(exercise
    ? finiteModes.includes(config.mode)?exercise.prompt:Array.from({length:Math.ceil(2000/(exercise.prompt.length+1))},
      ()=>exercise.prompt).join(config.mode==='code'?'\n\n':' ')
    :createTypingPrompt(config,seed));
  const startedAt=new Date(Date.now()+3_000);
  const run = await tx.typingRun.create({
    data: {
      studentId, mode: config.mode, scope: typingScope(config, date), prompt, startedAt, duration: config.duration,
      stage: config.mode === 'stages' ? config.stage : null,
      drill: config.mode === 'course' ? config.drill : null,
      dailyDate: config.mode === 'daily' ? date : null,
    },
    select: { id: true },
  });
  return { id: run.id, config, prompt, startsAt: startedAt.valueOf(), serverNow: Date.now() };
  });
}

export async function finishTypingRun(studentId: string, id: string, events: readonly TypingEvent[]) {
  return getPrisma().$transaction(async db => {
    const [locked] = await db.$queryRaw<{ id: string }[]>`
      SELECT id FROM "TypingRun" WHERE id = ${id} AND "studentId" = ${studentId} FOR UPDATE
    `;
    if (!locked) throw new MutationError('O‘yin topilmadi.', 404);
    const run = await db.typingRun.findUniqueOrThrow({ where: { id } });
    const saved = () => db.typingRun.findUniqueOrThrow({ where: { id }, select: scoreSelect });
    if (run.finishedAt) return saved();
    const elapsed = Date.now() - run.startedAt.valueOf();
    const duration = run.duration * 1000;
    if (elapsed < 0 || elapsed > duration + 10 * 60_000) throw new MutationError('O‘yin vaqti yaroqsiz.', 409);
    let state = emptyTyping;
    let previous = 0;
    let recent = 0;
    let finishedAt: number | null = null;
    const finite = finiteModes.includes(run.mode as TypingMode);
    for (let index = 0; index < events.length; index++) {
      const [ms, key] = events[index];
      if (ms < previous || ms > duration || ms > elapsed + 200) throw new MutationError('Tugma vaqtlari yaroqsiz.');
      while (events[recent][0] < ms - 1_000) recent++;
      if (index - recent >= 32) throw new MutationError('Tugmalar bir soniyada juda ko‘p kiritildi.');
      state = typeCharacter(state, run.prompt, key);
      previous = ms;
      if (finite && state.text === run.prompt) { finishedAt = ms; break; }
    }
    if (finishedAt === null && elapsed < duration - 150) throw new MutationError('Taymer hali tugamadi.', 409);
    const elapsedMs = finishedAt === null ? duration : Math.max(1_000, finishedAt);
    const score = typingMetrics(state, elapsedMs);
    if (!state.attempts) score.accuracy = 0;
    const stage = run.stage ? stages[run.stage - 1] : undefined;
    const passed = stage ? score.correct >= run.prompt.length * 0.9 && score.wpm >= stage.wpm && score.accuracy >= stage.accuracy
      : run.mode === 'course' && finishedAt !== null && score.accuracy >= 85;
    const difficulty = run.scope.split(':')[2] as Difficulty;
    const targetSpeed = botWpm[difficulty] ?? botWpm.medium;
    const botFinishMs = Math.ceil(run.prompt.length * 12_000 / targetSpeed);
    const bot = Math.min(run.prompt.length, Math.floor(targetSpeed * elapsedMs / 12_000));
    let raceResult = null;
    if (run.mode === 'race') {
      const lead = finishedAt === null ? score.correct - bot : botFinishMs - elapsedMs;
      raceResult = lead > 0 ? 'win' : lead < 0 ? 'loss' : 'tie';
    }
    const dailyCoins = run.dailyDate === today() && score.wpm >= dailyTarget.wpm && score.accuracy >= dailyTarget.accuracy
      ? await awardDailySlot(db, studentId, run.dailyDate, dailyTarget.slot, () => true) : 0;
    await db.typingRun.update({ where: { id }, data: { ...score, elapsedMs, finishedAt: new Date(), passed, raceResult, dailyCoins } });
    return saved();
  });
}
