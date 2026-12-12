import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import path from 'path';

export const IMAGE_DIR = path.resolve(
  process.env.IMAGE_DIR || 'storage/images'
);
export async function storeImage(data: string): Promise<string> {
  if (!data.startsWith('data:image/png;base64,') || data.length > 8_000_000)
    throw new Error('Ảnh AI không hợp lệ');
  const bytes = Buffer.from(
    data.slice('data:image/png;base64,'.length),
    'base64'
  );
  if (!bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
    throw new Error('Ảnh AI không phải PNG');
  await fs.mkdir(IMAGE_DIR, { recursive: true });
  const name = `${randomUUID()}.png`;
  await fs.writeFile(path.join(IMAGE_DIR, name), bytes, { flag: 'wx' });
  return `/api/images/${name}`;
}
export async function removeImage(url: string) {
  if (!/^\/api\/images\/[a-f0-9-]{36}\.png$/.test(url)) return;
  await fs
    .unlink(path.join(IMAGE_DIR, url.split('/').pop()!))
    .catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
}
