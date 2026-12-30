import { request } from 'node:http';

const BASE_URL = process.env.IMMO_TRACKER_API ?? 'http://localhost:3000';

export function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  return new Promise((resolve, reject) => {
    const req = request(`${BASE_URL}${path}`, { method, headers: { 'Content-Type': 'application/json' } }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => (text += chunk));
      res.on('error', reject);
      res.on('end', () => {
        if ((res.statusCode ?? 500) >= 400) reject(new Error(`Backend ${method} ${path}: ${res.statusCode} ${text.slice(0, 300)}`));
        else resolve((text ? JSON.parse(text) : null) as T);
      });
    });
    req.on('error', () => reject(new Error(`The immo-tracker backend is not reachable at ${BASE_URL}. Start it with "npm run dev" in immo-tracker/server.`)));
    req.end(body === undefined ? undefined : JSON.stringify(body));
  });
}

export const text = (value: unknown) => ({ content: [{ type: 'text' as const, text: typeof value === 'string' ? value : JSON.stringify(value) }] });
