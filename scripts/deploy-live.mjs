#!/usr/bin/env node
/**
 * AdarshFlow Live VPS Deployment Trigger (`pnpm deploy:live`)
 *
 * Verifies local git safety against `origin/dev`, then executes the
 * remote VPS deployment script (`/home/acw/infrastructure/scripts/deploy-adarshflow`)
 * over `ssh acw` so `origin/dev` goes live with DB backup, migrations,
 * health checks, and automatic image rollback on failure.
 */

import { execSync, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..');
const SSH_HOST = process.env.ADARSHFLOW_SSH_HOST || 'acw';
const REMOTE_DEPLOY_CMD =
  process.env.ADARSHFLOW_REMOTE_DEPLOY_CMD ||
  '/home/acw/infrastructure/scripts/deploy-adarshflow';

const args = new Set(process.argv.slice(2));
const allowDirty = args.has('--allow-dirty');
const dryRun = args.has('--dry-run');

function runGit(cmd) {
  return execSync(`git ${cmd}`, { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
}

function main() {
  const branch = runGit('branch --show-current');
  const dirty = runGit('status --porcelain');
  if (dirty && !allowDirty) {
    console.error(
      'ERROR: Local working tree has uncommitted changes. Commit/merge to `dev` first, or pass --allow-dirty.'
    );
    process.exit(1);
  }

  console.log(`Local branch: ${branch || '(detached)'}`);
  execSync('git fetch origin dev', { cwd: REPO_ROOT, stdio: 'inherit' });
  const originDevSha = runGit('rev-parse origin/dev');
  const headSha = runGit('rev-parse HEAD');

  if (branch === 'dev' && originDevSha !== headSha) {
    console.error(
      `ERROR: Local dev (${headSha.slice(0, 7)}) differs from origin/dev (${originDevSha.slice(0, 7)}). Push or pull first.`
    );
    process.exit(1);
  }

  console.log(`Deploying origin/dev (${originDevSha.slice(0, 7)}) to VPS (${SSH_HOST})...`);
  if (dryRun) {
    console.log(`[dry-run] ssh ${SSH_HOST} ${REMOTE_DEPLOY_CMD}`);
    return;
  }

  const res = spawnSync('ssh', ['-o', 'BatchMode=yes', SSH_HOST, REMOTE_DEPLOY_CMD], {
    stdio: 'inherit',
  });
  process.exit(res.status ?? 1);
}

main();
