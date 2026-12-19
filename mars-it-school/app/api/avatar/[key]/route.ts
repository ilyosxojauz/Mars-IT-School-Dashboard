import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { avatarFields, avatarSchema } from '@/lib/student-avatar';
import { drawAvatar, parseAvatar } from '@/lib/avatar-render';

const models = new Map<string, Promise<ReturnType<typeof parseAvatar>>>();
const thumbnails = new Map<string, Promise<Buffer>>();

export async function GET(_: Request, { params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  const pieces = key.split('-');
  if (pieces.length !== avatarFields.length) return new Response(null, { status: 404 });
  const result = avatarSchema.safeParse(Object.fromEntries(avatarFields.map((field, index) => [field, pieces[index]])));
  if (!result.success) return new Response(null, { status: 404 });
  const avatar = result.data;
  let model = models.get(avatar.character);
  if (!model) {
    model = readFile(join(process.cwd(), 'public', 'avatars', `${avatar.character}.glb`))
      .then(file => parseAvatar(Uint8Array.from(file).buffer));
    models.set(avatar.character, model);
  }
  let thumbnail = thumbnails.get(key);
  if (!thumbnail) {
    thumbnail = model.then(parts => sharp(Buffer.from(drawAvatar(parts, avatar, 0.27, 144, true)),
      { raw: { width: 144, height: 144, channels: 4 } }).resize(96).webp({ quality: 86 }).toBuffer());
    if (thumbnails.size >= 128) thumbnails.delete(thumbnails.keys().next().value!);
    thumbnails.set(key, thumbnail);
  }
  return new Response(Uint8Array.from(await thumbnail), { headers: {
    'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=604800, immutable', 'X-Content-Type-Options': 'nosniff',
  } });
}
