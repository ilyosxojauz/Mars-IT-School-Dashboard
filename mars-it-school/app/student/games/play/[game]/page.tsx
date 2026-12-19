import { notFound } from 'next/navigation';
import { playCatalog, type PlayGame } from '@/lib/play-catalog';
import { playSnapshot } from '@/lib/play';
import { getStudentAccount } from '../../../data';
import { GameWindow } from '../game-window';
import { QuizWindow } from '../quiz-client';

export default async function PlayGamePage({params,searchParams}: {
  params:Promise<{game:string}>;searchParams:Promise<{room?:string}>;
}) {
  const [student, route] = await Promise.all([getStudentAccount(),params]);
  const game = route.game as PlayGame;
  if (!Object.hasOwn(playCatalog, game) || !playCatalog[game].ready) notFound();
  if (game === 'quiz') {
    const {room} = await searchParams;
    return <QuizWindow initialRoomId={typeof room==='string' && /^[a-z0-9_-]{1,80}$/i.test(room)?room:undefined} />;
  }
  return <GameWindow game={game} initial={await playSnapshot(student.id,game)} />;
}
