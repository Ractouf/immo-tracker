import { Injectable } from '@nestjs/common';
import { promises as fs } from 'fs';
import { join } from 'path';

const FILE = join(__dirname, '..', '..', 'data', 'contact-profile.json');

export interface ContactProfile {
  name: string;
  phone: string;
  situation: string;
  availability: string;
}

@Injectable()
export class ContactProfileStore {
  async get(): Promise<ContactProfile> {
    try {
      return parse(JSON.parse(await fs.readFile(FILE, 'utf-8')));
    } catch (error: any) {
      if (error.code === 'ENOENT') return parse(null);
      throw error;
    }
  }

  async save(value: unknown): Promise<ContactProfile> {
    const profile = parse(value);
    await fs.mkdir(join(FILE, '..'), { recursive: true });
    await fs.writeFile(FILE, JSON.stringify(profile, null, 2), 'utf-8');
    return profile;
  }
}

function parse(value: any): ContactProfile {
  const text = (key: keyof ContactProfile) => (typeof value?.[key] === 'string' ? value[key].trim() : '');
  return { name: text('name'), phone: text('phone'), situation: text('situation'), availability: text('availability') };
}
