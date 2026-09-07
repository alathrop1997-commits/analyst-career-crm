import { get } from '@vercel/blob';
import fs from 'node:fs/promises';
import path from 'node:path';

const BLOB_PATH = 'analyst-career-crm/directory.json';

async function starter() {
  const p = path.join(process.cwd(), 'public', 'starter-data.json');
  return JSON.parse(await fs.readFile(p, 'utf8'));
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
  try {
    const result = await get(BLOB_PATH, { access: 'public', useCache: false });
    if (result?.statusCode === 200 && result.stream) {
      const text = await new Response(result.stream).text();
      return res.status(200).json(JSON.parse(text));
    }
  } catch (err) {
    // Blob is optional until connected. Fall through to bundled starter data.
  }
  return res.status(200).json(await starter());
}
