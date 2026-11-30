import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const backend = spawn('node', ['backend/src/server.js'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

const frontend = spawn('npm', ['--prefix', 'frontend', 'run', 'dev'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

function stopAll() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', stopAll);
process.on('SIGTERM', stopAll);
