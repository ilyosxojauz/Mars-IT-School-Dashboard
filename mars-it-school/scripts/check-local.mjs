import { readFileSync, realpathSync } from 'node:fs';
import pg from 'pg';

const action = process.argv[2];

try {
  if (action === 'dashboard') {
    const response = await fetch('http://127.0.0.1:3000/login', {signal: AbortSignal.timeout(4000)});
    if (!response.ok || !(await response.text()).includes('MARS IT School | CRM')) {
      throw new Error('Port 3000 is not serving the MARS Dashboard login page.');
    }
  } else if (action === 'algo') {
    const token=readFileSync('.postgres/algo-runner.token','utf8').trim();
    const response=await fetch('http://127.0.0.1:3017/health',{
      headers:{Authorization:'Bearer '+token}, signal:AbortSignal.timeout(1200), redirect:'error'
    });
    if(!response.ok || !(await response.json()).ready)throw Error('Port 3017 is not serving the local Algo runner.');
  } else {
    const connectionString = process.env.DATABASE_URL;
    const database = new URL(connectionString);
    if (database.protocol !== 'postgresql:' || database.hostname !== '127.0.0.1' || !database.port) {
      throw new Error('DATABASE_URL must identify the existing local PostgreSQL server.');
    }
    if (action === 'port') {
      console.log(database.port);
    } else {
      const client = new pg.Client({connectionString, connectionTimeoutMillis: 2500, query_timeout: 2500});
      try {
        await client.connect();
      if(action==='notifications'){
        const {rows:[worker]}=await client.query('SELECT pg_try_advisory_lock(941821) AS vacant');
        if(worker.vacant){await client.query('SELECT pg_advisory_unlock(941821)');process.exitCode=2;}
      }
        const {rows: [server]} = await client.query(
          "SELECT current_setting('data_directory', true) AS directory"
        );
        if (!server.directory || realpathSync(server.directory).toLowerCase() !== realpathSync('.postgres').toLowerCase()) {
          throw new Error('DATABASE_URL is connected to a different PostgreSQL data directory.');
        }
      } finally {
        await client.end();
      }
    }
  }
} catch (error) {
  const code = error.code ?? error.cause?.code;
  if (code === 'ECONNREFUSED') {
    process.exitCode = 2;
  } else if (code === '57P03' || error.name === 'TimeoutError') {
    process.exitCode = 3;
  } else {
    console.error(error.message);
    process.exitCode = 1;
  }
}
