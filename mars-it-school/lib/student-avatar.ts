import { z } from 'zod';

export const avatarOptions = {
  character: { robot: 'Orbita roboti', astronaut: 'Mars tadqiqotchisi' },
  hat: { none: 'Bosh kiyimsiz', antenna: 'Antenna', cap: 'Kepka' },
  suit: { cobalt: 'Kobalt', amber: 'Qahrabo', mint: 'Yalpiz', violet:'Binafsha skafandr' },
  shoes: { ink: 'To‘q ko‘k', cream: 'Oq', scarlet: 'Qizil' },
  accessory: { none: 'Aksessuarsiz', pack: 'Ekspeditsiya ryukzagi', badge: 'Orbit nishoni', goldbadge:'Oltin orbit nishoni' },
  background: { space: 'Orbita', dawn: 'Tong', ice: 'Muzlik', orbit: 'Ko‘k orbita', aurora: 'Yashil qutb yog‘dusi' },
} as const;

export const avatarSchema = z.object({
  character: z.enum(['robot', 'astronaut']),
  hat: z.enum(['none', 'antenna', 'cap']),
  suit: z.enum(['cobalt', 'amber', 'mint','violet']),
  shoes: z.enum(['ink', 'cream', 'scarlet']),
  accessory: z.enum(['none', 'pack', 'badge','goldbadge']),
  background: z.enum(['space', 'dawn', 'ice', 'orbit', 'aurora']),
}).strict();

export type StudentAvatar = z.infer<typeof avatarSchema>;
export const avatarFields = Object.keys(avatarOptions) as (keyof StudentAvatar)[];
export const premiumAvatarValues: Partial<Record<keyof StudentAvatar, readonly string[]>> = {
  suit:['violet'], accessory:['goldbadge'], background:['orbit','aurora'],
};

export function readAvatar(value: unknown, tone?: string): StudentAvatar {
  const result = avatarSchema.safeParse(value);
  if (result.success) return result.data;
  return {
    character: 'robot', hat: 'none', suit: 'cobalt', shoes: 'ink', accessory: 'none',
    background: tone === 'orbit' || tone === 'aurora' ? tone : 'space',
  };
}

export function avatarImage(avatar: StudentAvatar) {
  return `/api/avatar/${avatarFields.map(field => avatar[field]).join('-')}`;
}
