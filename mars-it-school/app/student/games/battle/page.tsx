import type { Metadata } from 'next';
import { battleLobby } from '@/lib/battle';
import { getPrisma } from '@/lib/db';
import { getStudentAccount } from '../../data';
import { BattleArena } from './battle-arena';

export const metadata: Metadata = { title: 'Battle Arena | MARS IT School' };

export default async function BattlePage({searchParams}:{searchParams:Promise<{room?:string}>}) {
  const [student,query]=await Promise.all([getStudentAccount(),searchParams]);
  const lobby=await battleLobby(student.id);
  const room=typeof query.room==='string'?await getPrisma().battleRoom.findUnique({
    where:{id:query.room,players:{some:{studentId:student.id}}},select:{id:true},
  }):null;
  return <BattleArena initial={{...lobby,active:room?.id??lobby.active}} key={room?.id}/>;
}
