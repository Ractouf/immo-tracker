import { execFile } from 'child_process';
import { promises as fs } from 'fs';
import { join } from 'path';
import { setTimeout as sleep } from 'timers/promises';
import { promisify } from 'util';
import { chromium, type Page } from 'playwright-core';

const run = promisify(execFile);
const START_TIMEOUT_MS = 15_000;

export interface Chrome {
  page: Page;
  show(): Promise<void>;
  close(): Promise<void>;
}

export function openChrome(profileDir: string): Promise<Chrome> {
  return process.platform === 'darwin' ? openInBackground(profileDir) : openInFront(profileDir);
}

async function openInFront(profileDir: string): Promise<Chrome> {
  const context = await chromium.launchPersistentContext(profileDir, { channel: 'chrome', headless: false, viewport: null });
  const page = context.pages()[0] ?? (await context.newPage());
  return { page, show: () => page.bringToFront(), close: () => context.close() };
}

async function openInBackground(profileDir: string): Promise<Chrome> {
  const portFile = join(profileDir, 'DevToolsActivePort');
  return (await connect(portFile).catch(() => null)) ?? (await start(profileDir, portFile));
}

async function start(profileDir: string, portFile: string): Promise<Chrome> {
  await fs.rm(portFile, { force: true });
  await run('open', [
    '-g', '-j', '-n', '-a', 'Google Chrome', '--args',
    '--remote-debugging-port=0', `--user-data-dir=${profileDir}`, '--no-first-run', '--no-default-browser-check', 'about:blank',
  ]);
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (!(await fs.readFile(portFile, 'utf-8').catch(() => '')).includes('/devtools/')) {
    if (Date.now() > deadline) throw new Error('Chrome did not start');
    await sleep(100);
  }
  return connect(portFile);
}

async function connect(portFile: string): Promise<Chrome> {
  const [port, path] = (await fs.readFile(portFile, 'utf-8')).trim().split('\n');
  const browser = await chromium.connectOverCDP(`ws://127.0.0.1:${port}${path}`, { timeout: START_TIMEOUT_MS });
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? (await context.newPage());
  const session = await browser.newBrowserCDPSession();
  return {
    page,
    show: async () => {
      const { processInfo } = await session.send('SystemInfo.getProcessInfo');
      const pid = processInfo.find((p) => p.type === 'browser')?.id;
      await run('osascript', ['-l', 'JavaScript', '-e', `ObjC.import('AppKit'); $.NSRunningApplication.runningApplicationWithProcessIdentifier(${pid}).activateWithOptions(3)`]);
    },
    close: async () => {
      await session.send('Browser.close');
    },
  };
}
