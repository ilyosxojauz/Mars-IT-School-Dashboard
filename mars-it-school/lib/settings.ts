import { z } from 'zod';
import { getPrisma } from './db.ts';

export const schoolSettingsInput=z.object({
  schoolName:z.string().trim().min(2,'Markaz nomini kiriting.').max(100),
  contactEmail:z.string().trim().max(160).pipe(z.union([z.literal(''),z.email('Email manzilini tekshiring.')])),
  contactPhone:z.string().trim().max(32).regex(/^[+0-9 ()-]*$/,'Telefon raqamini tekshiring.')
});

export function getSchoolSettings() {
  return getPrisma().schoolSettings.findUniqueOrThrow({where:{id:1},omit:{id:true}});
}
