#!/usr/bin/env node
// Genereret af software-factory — kør "factory ci anvend" for at opdatere.
// Kører lektie-kontrollerne i denne mappe mod et projekt: node .factory/checks/run.mjs [rod]

import { readdir, readFile, stat, realpath } from 'node:fs/promises';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { join, relative, dirname, extname, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SKIP_DIRS = new Set(['node_modules', '.next', 'dist', 'build', '.git', '.factory', 'coverage', '.turbo']);
const EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.mts', '.cts']);
const MAX_BYTES = 1024 * 1024;
const CHECK_TIMEOUT_MS = 30000;

async function collect(root, dir = root, out = []) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) await collect(root, path, out);
    } else if (entry.isFile() && EXTENSIONS.has(extname(entry.name))) {
      if ((await stat(path)).size <= MAX_BYTES) {
        out.push({ fil: relative(root, path).split('\\').join('/'), tekst: await readFile(path, 'utf8') });
      }
    }
  }
  return out;
}

function withTimeout(promise, id) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${id}: over ${CHECK_TIMEOUT_MS} ms`)), CHECK_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

export async function runChecks(root, modules) {
  const files = await collect(root);
  const fund = [];
  const fejl = [];
  for (const mod of modules) {
    try {
      const result = await withTimeout(Promise.resolve().then(() => mod.check(files)), mod.id);
      for (const f of result) fund.push({ ...f, id: mod.id });
    } catch (err) {
      fejl.push({ id: mod.id, fejl: err.message });
    }
  }
  return { fund, fejl };
}

// Hver kontrol kører i sin egen worker, så en synkron kontrol, der hænger, kan stoppes.
function runInWorker(path, files, timeoutMs) {
  return new Promise((resolve) => {
    const worker = new Worker(fileURLToPath(import.meta.url), { workerData: { path, files } });
    const fail = (fejl) => resolve({ fejl: { id: basename(path), fejl } });
    const timer = setTimeout(() => {
      worker.terminate();
      fail(`stoppet efter ${timeoutMs} ms`);
    }, timeoutMs);
    worker.once('message', (msg) => {
      clearTimeout(timer);
      worker.terminate();
      resolve(msg.fejl ? { fejl: { id: msg.id ?? basename(path), fejl: msg.fejl } } : { fund: msg.fund.map((f) => ({ ...f, id: msg.id })) });
    });
    worker.once('error', (err) => {
      clearTimeout(timer);
      fail(err.message);
    });
  });
}

export async function runCheckFiles(root, paths, { timeoutMs = CHECK_TIMEOUT_MS } = {}) {
  const files = await collect(root);
  const fund = [];
  const fejl = [];
  for (const path of paths) {
    const res = await runInWorker(path, files, timeoutMs);
    if (res.fejl) fejl.push(res.fejl);
    else fund.push(...res.fund);
  }
  return { fund, fejl };
}

async function workerMain() {
  const { path, files } = workerData;
  let id;
  try {
    const mod = await import(pathToFileURL(path).href);
    id = mod.id;
    parentPort.postMessage({ id, fund: await mod.check(files) });
  } catch (err) {
    parentPort.postMessage({ id, fejl: err.message });
  }
}

async function main() {
  const root = process.argv[2] ?? process.cwd();
  const names = (await readdir(HERE)).filter((n) => n.endsWith('.mjs') && n !== 'run.mjs').sort();
  const { fund, fejl } = await runCheckFiles(root, names.map((n) => join(HERE, n)));
  for (const f of fund) console.log(`${f.fil}:${f.linje} [${f.id}] ${f.besked}`);
  for (const f of fejl) console.log(`FEJL [${f.id}] ${f.fejl}`);
  console.log(`${names.length} kontroller, ${fund.length} fund, ${fejl.length} fejl`);
  process.exitCode = fund.length || fejl.length ? 1 : 0;
}

async function isEntryPoint() {
  if (!process.argv[1]) return false;
  const entry = await realpath(process.argv[1]).catch(() => process.argv[1]);
  return pathToFileURL(entry).href === pathToFileURL(await realpath(fileURLToPath(import.meta.url))).href;
}

if (!isMainThread) await workerMain();
else if (await isEntryPoint()) await main();
