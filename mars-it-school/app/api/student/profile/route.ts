import sharp from 'sharp';
import { z } from 'zod';
import { getPrisma } from '@/lib/db';
import { getSessionUser, sameOrigin } from '@/lib/session';
import { avatarFields, avatarSchema, premiumAvatarValues } from '@/lib/student-avatar';
import { lockWallet } from '@/lib/gamification';

const MAX_PHOTO = 4 * 1024 * 1024;
const update = z.discriminatedUnion('action', [
  z.object({ action: z.literal('bio'), bio: z.string().trim().max(500) }).strict(),
  z.object({ action: z.literal('avatar'), avatar: avatarSchema }).strict(),
  z.object({ action: z.literal('remove-photo') }).strict(),
]);

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId || !sameOrigin(request)) return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  const parsed = update.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: 'Profil ma’lumotlarini tekshiring.' }, { status: 400 });
  const studentId = user.studentId;
  const db = getPrisma();
  if (parsed.data.action === 'remove-photo') {
    await db.$transaction(async transaction => {
      await lockWallet(transaction, studentId);
      await transaction.studentProfilePhoto.deleteMany({ where: { studentId } });
    });
  } else if (parsed.data.action === 'bio') {
    const { bio } = parsed.data;
    await db.$transaction(async transaction => {
      await lockWallet(transaction, studentId);
      await transaction.studentProfile.upsert({ where: { studentId }, create: { studentId, bio }, update: { bio } });
    });
  } else {
    const { avatar } = parsed.data;
    const saved = await db.$transaction(async transaction => {
      await lockWallet(transaction, studentId);
      const premium=avatarFields.filter(field=>premiumAvatarValues[field]?.includes(avatar[field])).map(field=>avatar[field]);
      const owned=premium.length?await transaction.coinPurchase.findMany({
        where:{studentId,status:'FULFILLED',category:{in:['DECOR','CLOTHING','ACCESSORY']},product:{tone:{in:premium}}},
        select:{productId:true,product:{select:{tone:true}}},
      }):[];
      if(premium.some(tone=>!owned.some(item=>item.product.tone===tone)))return false;
      await transaction.studentProfile.upsert({ where: { studentId }, create: { studentId, avatar }, update: { avatar } });
      await transaction.student.update({ where: { id: studentId }, data: { avatarProductId: owned.find(item=>item.product.tone===avatar.background)?.productId ?? null } });
      return true;
    });
    if (!saved) return Response.json({ error: 'Bu avatar bezagi Mars Shop orqali ochiladi.' }, { status: 403 });
  }
  return Response.json({ message: 'Profil saqlandi.' });
}

export async function PUT(request: Request) {
  const user = await getSessionUser();
  if (!user) return Response.json({ error: 'Avval tizimga kiring.' }, { status: 401 });
  if (user.role !== 'STUDENT' || !user.studentId || !sameOrigin(request, 'application/octet-stream')) {
    return Response.json({ error: 'Ruxsat yo‘q.' }, { status: 403 });
  }
  const tooLarge = () => Response.json({ error: 'Rasm 4 MB dan oshmasligi kerak.' }, { status: 413 });
  if (Number(request.headers.get('content-length')) > MAX_PHOTO) return tooLarge();
  if (!request.body) return Response.json({ error: 'Rasm tanlang.' }, { status: 400 });
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_PHOTO) {
        void reader.cancel().catch(() => undefined);
        return tooLarge();
      }
      chunks.push(value);
    }
  } catch { return Response.json({ error: 'Rasm to‘liq yuklanmadi.' }, { status: 400 }); }
  finally { reader.releaseLock(); }
  let data: Uint8Array<ArrayBuffer>;
  try {
    const image = sharp(Buffer.concat(chunks, size), { limitInputPixels: 16_000_000, failOn: 'error' });
    const metadata = await image.metadata();
    if (!metadata.format || !['jpeg', 'png', 'webp'].includes(metadata.format)) throw new Error('Unsupported photo');
    data = Uint8Array.from(await image.rotate().resize(400, 400, { fit: 'cover', withoutEnlargement: true }).webp({ quality: 86 }).toBuffer());
  } catch { return Response.json({ error: 'JPEG, PNG yoki WebP rasm tanlang.' }, { status: 400 }); }
  const studentId = user.studentId;
  await getPrisma().$transaction(async transaction => {
    await lockWallet(transaction, studentId);
    await transaction.studentProfile.upsert({
      where: { studentId }, create: { studentId, photo: { create: { data } } },
      update: { photo: { upsert: { create: { data }, update: { data } } } },
    });
  });
  return Response.json({ message: 'Profil rasmi saqlandi.' });
}
