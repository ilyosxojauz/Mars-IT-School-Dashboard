const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { join } = require('node:path');

function startNext() {
  if (process.env.MARS_DEV_IN_PROCESS === '1') {
    // Preserve Turbopack and Fast Refresh when the CLI cannot launch a child process.
    process.env.NODE_ENV = 'development';
    process.env.__NEXT_DEV_SERVER = '1';
    process.env.TURBOPACK = '1';
    const { startServer } = require('next/dist/server/lib/start-server');
    startServer({
      dir: process.cwd(),
      isDev: true,
      hostname: '127.0.0.1',
      port: Number(process.env.PORT ?? 3000),
      allowRetry: false
    }).catch(error => {
      console.error(error);
      process.exitCode = 1;
    });
    return;
  }

  const cli = require.resolve('next/dist/bin/next');
  process.argv.splice(1, 1, cli, 'dev', '--hostname', '127.0.0.1');
  require(cli);
}

if (process.platform === 'win32' && existsSync(join(__dirname, '..', '.postgres'))) {
  const database = spawnSync('powershell.exe', [
    '-NoLogo', '-NoProfile', '-ExecutionPolicy', 'RemoteSigned',
    '-File', join(__dirname, 'start-local.ps1'), '-DatabaseOnly', '-WithAlgo'
  ], { stdio: 'inherit' });

  if (database.error) {
    console.error(database.error.message);
  }
  process.exitCode = database.status ?? 1;
}

if (!process.exitCode) {
  startNext();
}
