import type { Metadata } from 'next';
import { defaultTypingConfig, normalizeTypingConfig } from '@/lib/typing-rules';
import { typingOverview } from '@/lib/typing-arena';
import { getStudentAccount } from '../../data';
import { TypingArena } from './typing-arena';

export const metadata: Metadata = { title: 'Typing Arena | MARS IT School' };

export default async function TypingArenaPage({ searchParams }: { searchParams: Promise<{ mode?: string }> }) {
  const [student, query] = await Promise.all([getStudentAccount(), searchParams]);
  const config = normalizeTypingConfig({ ...defaultTypingConfig, mode: query.mode === 'daily' ? 'daily' : 'words' });
  const overview = await typingOverview(student.id, config);
  return <TypingArena initialConfig={config} initialOverview={overview} />;
}
