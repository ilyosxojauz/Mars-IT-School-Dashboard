import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomUUID } from 'node:crypto';
import { entities, tables, type Entity, type Dataset, type Row } from './entities.ts';

export type Value = string | number | null;
export interface Connection {
  query(sql: string, ...values: Value[]): Promise<Row[]>;
  run(sql: string, ...values: Value[]): Promise<number>;
}
const globalDb = globalThis as typeof globalThis & { marsPrisma?:PrismaClient };

class SerialTransactionAdapter extends PrismaPg {
  async connect() {
    const adapter = await super.connect();
    const startTransaction = adapter.startTransaction.bind(adapter);
    adapter.startTransaction = async (isolationLevel) => {
      const transaction = await startTransaction(isolationLevel);
      // Prisma can fetch sibling relations concurrently on one PostgreSQL client.
      let pending: Promise<unknown> = Promise.resolve();
      function enqueue<T>(operation: () => Promise<T>): Promise<T> {
        const result = pending.then(operation);
        pending = result.catch(() => {});
        return result;
      }
      const queryRaw = transaction.queryRaw.bind(transaction);
      const executeRaw = transaction.executeRaw.bind(transaction);
      const commit = transaction.commit.bind(transaction);
      const rollback = transaction.rollback.bind(transaction);
      transaction.queryRaw = query => enqueue(() => queryRaw(query));
      transaction.executeRaw = query => enqueue(() => executeRaw(query));
      transaction.commit = () => enqueue(commit);
      transaction.rollback = () => enqueue(rollback);
      return transaction;
    };
    return adapter;
  }
}

export function getPrisma() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required.');
  const cached=globalDb.marsPrisma;
  // Separately bundled Next.js routes can load different PrismaClient constructors.
  // Reuse the process-wide client after checking the delegates required by this app.
  if (cached?.session && cached.user && cached.lessonCoin && cached.homeworkSubmission && cached.studentLessonProgress && cached.courseBlock && cached.homeworkAttempt && cached.dailyPracticeDay && cached.studentProfile && cached.typingRun && cached.battleRoom && cached.playRun && cached.algoSolve && cached.branch && cached.hackContest && cached.directMessage && cached.notification) return cached;

  const client=new PrismaClient({adapter:new SerialTransactionAdapter({connectionString})});
  if (!client.session || !client.user || !client.gameContent) throw new Error('Prisma Client is out of date. Run prisma generate and restart Next.js.');
  globalDb.marsPrisma=client;
  return client;
}
function adapter(db: Prisma.TransactionClient): Connection {
  const statement = (sql:string, values:Value[]) => Prisma.sql(sql.split('?'),...values);
  return {
    async query(sql,...values) {
      const rows = await db.$queryRaw<Record<string,unknown>[]>(statement(sql,values));
      return rows.map(row => Object.fromEntries(Object.entries(row).map(([key,value]) => {
        if (value instanceof Date) return [key,value.toISOString()];
        if (Prisma.Decimal.isDecimal(value) || typeof value === 'bigint') {
          const number=Number(value);
          return [key,Number.isSafeInteger(number)?number:value.toString()];
        }
        return [key,value];
      })) as Row);
    },
    run:(sql,...values) => db.$executeRaw(statement(sql,values))
  };
}
export async function transaction<T>(fn:(db:Connection)=>Promise<T>) {
  for (let attempt=0; ; attempt++) {
    try {
      return await getPrisma().$transaction(db=>fn(adapter(db)),{isolationLevel:'Serializable',timeout:15000});
    } catch (error) {
      if (attempt>=3 || !/P2034|40001|serialization/i.test(String(error)+JSON.stringify(error))) throw error;
      await new Promise(resolve=>setTimeout(resolve,30*(attempt+1)));
    }
  }
}
const id = (value:string) => '"' + value + '"';
export async function insert(db:Connection, entity:Entity, data:Record<string,Value>, rowId:string = randomUUID()) {
  const entries=Object.entries({id:rowId,...data});
  const keys=entries.map(([key])=>id(key)).join(', ');
  const params=entries.map(([key])=>key==='createdAt'?'CAST(? AS TIMESTAMP)':'?').join(', ');
  await db.run('INSERT INTO '+id(tables[entity])+' ('+keys+', "updatedAt") VALUES ('+params+', CURRENT_TIMESTAMP)',...entries.map(([,value])=>value));
  return rowId;
}
export function update(db:Connection, entity:Entity, rowId:string, data:Record<string,Value>) {
  const entries=Object.entries(data);
  return db.run('UPDATE '+id(tables[entity])+' SET '+entries.map(([key])=>id(key)+' = ?').join(', ')+', "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ?',...entries.map(([,value])=>value),rowId);
}
export function remove(db:Connection, entity:Entity, rowId:string) {
  return db.run('DELETE FROM '+id(tables[entity])+' WHERE "id" = ?',rowId);
}
export function listRecords(entity:Entity, rowId:string|null) {
  return transaction(db=>db.query('SELECT * FROM '+id(tables[entity])+
    (rowId?' WHERE "id" = ?':'')+' ORDER BY "createdAt" DESC, "id" ASC',...(rowId?[rowId]:[])));
}

export function dataset() {
  return transaction(async db=>{
    const rows=await Promise.all(entities.map(entity=>db.query('SELECT * FROM '+id(tables[entity])+' ORDER BY "createdAt" DESC, "id" ASC')));
    return Object.fromEntries(entities.map((entity,index)=>[entity,rows[index]])) as Dataset;
  });
}
