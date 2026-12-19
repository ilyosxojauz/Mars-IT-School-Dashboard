import { randomInt } from 'node:crypto';

export type Memory = { deck: number[]; matched: number[]; open: number[]; turns: number };
export function newMemory(): Memory {
  const deck = Array.from({ length: 16 }, (_, index) => index % 8);
  for (let index = deck.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [deck[other], deck[index]] = [deck[index], deck[other]];
  }
  return { deck, matched: [], open: [], turns: 0 };
}

export function flipMemory(memory: Memory, index: number) {
  if (!Number.isInteger(index) || index < 0 || index >= memory.deck.length || memory.matched.includes(index)) return null;
  const open = memory.open.length === 2 ? [] : [...memory.open];
  if (open.includes(index)) return null;
  open.push(index);
  const matched = [...memory.matched];
  if (open.length === 2 && memory.deck[open[0]] === memory.deck[open[1]]) matched.push(...open);
  return { ...memory, open, matched, turns: memory.turns + Number(open.length === 2) };
}

export function publicMemory(memory: Memory) {
  return { turns: memory.turns, matched: memory.matched, cards: memory.deck.map((card, index) =>
    memory.open.includes(index) || memory.matched.includes(index) ? card : null) };
}
