import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';

const FILE = join(__dirname, '..', '..', 'data', 'merge-decisions.json');

/** Pairs you said are not the same flat (by listing id): never suggested or merged again. */
@Injectable()
export class MergeDecisionsStore {
  async notSame(): Promise<Set<string>> {
    try {
      const { notSame } = JSON.parse(await fs.readFile(FILE, 'utf-8')) as { notSame?: [string, string][] };
      return new Set((notSame ?? []).map(([a, b]) => pairKey(a, b)));
    } catch (error: any) {
      if (error.code === 'ENOENT') return new Set();
      throw error;
    }
  }

  async addNotSame(a: string, b: string): Promise<void> {
    const keys = await this.notSame();
    keys.add(pairKey(a, b));
    await fs.mkdir(join(FILE, '..'), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify({ notSame: [...keys].map((k) => k.split('|')) }, null, 1), 'utf-8');
  }
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
