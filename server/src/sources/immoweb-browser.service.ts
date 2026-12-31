import { Injectable, Logger } from '@nestjs/common';
import { homedir } from 'os';
import { join } from 'path';
import type { Page } from 'playwright-core';
import { openChrome, type Chrome } from './helpers/chrome.helper';

const HOME_URL = 'https://www.immoweb.be/en';
const PROFILE_DIR = join(homedir(), '.immo-tracker', 'chrome');
const PAUSE_MS = 500;
const IDLE_CLOSE_MS = 15_000;
const REQUEST_TIMEOUT_MS = 15_000;
const CHALLENGE_TIMEOUT_MS = 120_000;
const BLOCKED_MS = 60_000;

export interface BrowserResponse {
  status: number;
  data: string;
}

@Injectable()
export class ImmowebBrowserService {
  private readonly logger = new Logger(ImmowebBrowserService.name);
  private queue: Promise<unknown> = Promise.resolve();
  private chrome: Chrome | null = null;
  private idleTimer: NodeJS.Timeout | undefined;
  private blockedUntil = 0;

  get(url: string, accept = 'text/html'): Promise<BrowserResponse> {
    const response = this.queue.then(() => this.load(url, accept));
    this.queue = response.catch(() => undefined).then(() => new Promise((resolve) => setTimeout(resolve, PAUSE_MS)));
    return response;
  }

  private async load(url: string, accept: string): Promise<BrowserResponse> {
    clearTimeout(this.idleTimer);
    if (Date.now() < this.blockedUntil) throw new Error('Immoweb challenge not solved');
    try {
      const page = await this.openPage();
      let response = await this.fetchIn(page, url, accept);
      if (response.challenged) {
        await this.visit(page, url);
        response = await this.fetchIn(page, url, accept);
      }
      if (response.challenged) {
        this.blockedUntil = Date.now() + BLOCKED_MS;
        throw new Error('Immoweb keeps challenging the browser');
      }
      return { status: response.status, data: response.data };
    } finally {
      this.idleTimer = setTimeout(() => (this.queue = this.queue.then(() => this.close())), IDLE_CLOSE_MS);
    }
  }

  private async openPage(): Promise<Page> {
    if (this.chrome && !this.chrome.page.isClosed()) return this.chrome.page;
    await this.close();
    this.chrome = await openChrome(PROFILE_DIR);
    try {
      await this.visit(this.chrome.page, HOME_URL);
      return this.chrome.page;
    } catch (error) {
      await this.close();
      throw error;
    }
  }

  private async visit(page: Page, url: string): Promise<void> {
    const passed = page
      .waitForResponse((r) => r.request().isNavigationRequest() && r.frame() === page.mainFrame() && r.status() < 300 && !r.headers()['cf-mitigated'], { timeout: CHALLENGE_TIMEOUT_MS })
      .then(() => page.waitForEvent('domcontentloaded'))
      .then(() => true, () => false);
    const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: REQUEST_TIMEOUT_MS });
    if (response?.headers()['cf-mitigated']) {
      this.logger.warn('Immoweb shows a challenge: solve it in the Chrome window');
      await this.chrome?.show().catch((error: Error) => this.logger.warn(`Could not show Chrome: ${error.message}`));
      if (!(await passed)) {
        this.blockedUntil = Date.now() + BLOCKED_MS;
        throw new Error('Immoweb challenge not solved');
      }
    }
  }

  private fetchIn(page: Page, url: string, accept: string): Promise<BrowserResponse & { challenged: boolean }> {
    return page.evaluate(
      async ({ url, accept, timeout }) => {
        const response = await fetch(url, { headers: { Accept: accept }, signal: AbortSignal.timeout(timeout) });
        return { status: response.status, data: await response.text(), challenged: response.headers.has('cf-mitigated') };
      },
      { url, accept, timeout: REQUEST_TIMEOUT_MS },
    );
  }

  private async close(): Promise<void> {
    const chrome = this.chrome;
    this.chrome = null;
    await chrome?.close().catch(() => undefined);
  }
}
