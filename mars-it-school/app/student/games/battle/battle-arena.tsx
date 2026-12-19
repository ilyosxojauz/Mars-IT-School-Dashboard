'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Bot, Check, ChevronRight, Clock3, Code2, Copy, Flag, Globe2, History, Orbit, Radio, Search, Shield, Swords, Trophy, UserPlus, Users, Zap } from 'lucide-react';
import type { actOnBattle, battleLobby, getBattleState } from '@/lib/battle';
import { battleCategories, battleDifficulties, battleDifficultyLabels, battleEmotes, battleRewards, battleSizes, battleTiming,
  type BattleCategory, type BattleDifficulty, type BattleEmote } from '@/lib/battle-rules';
import styles from './battle.module.css';

type Lobby = Awaited<ReturnType<typeof battleLobby>>;
type Room = NonNullable<Awaited<ReturnType<typeof getBattleState>>>;
type Action = Parameters<typeof actOnBattle>[1];
const endings: Record<string, string> = { win: 'G‘alaba', loss: 'Mag‘lubiyat', draw: 'Durang' };
const letters = ['A', 'B', 'C', 'D'];
const localDate = new Intl.DateTimeFormat('uz-Latn-UZ', { day: 'numeric', month: 'short', timeZone: 'Asia/Tashkent' });

function Scores({ room }: { room: Room }) {
  const previous = room.phase === 'finished' ? [...room.players].sort((a, b) => b.score - a.score) : room.players;
  return <section className={styles.panel}>
    <h2><Flag size={18} /> Jonli natijalar</h2>
    <ol className={styles.scores}>
      {previous.map(player => <li key={player.id} data-self={player.self}>
        <div><strong>{player.name}</strong>{player.self && <small> · Siz</small>}
          {player.reaction && <span className={styles.reactionBubble} aria-label="Emotsiya">{battleEmotes[player.reaction as BattleEmote]}</span>}
          {room.phase === 'finished' && player.outcome && <p>{endings[player.outcome]} · +{player.xp} XP</p>}
        </div>
        {(room.phase === 'question' || room.phase === 'reveal') && player.answered && <Check size={16} aria-label="Javob berdi" />}
        <b>{player.score}</b>
      </li>)}
    </ol>
  </section>;
}

function Rankings({ lobby }: { lobby: Lobby }) {
  return <aside className={styles.stack}>
    <section className={styles.panel}>
      <h2><Trophy size={18} /> Reyting · Top 10</h2>
      {lobby.ranking.length ? <ol className={styles.scores}>{lobby.ranking.map((row, index) => <li key={index} data-self={row.self}>
        <small>{String(index + 1).padStart(2, '0')}</small><div><strong>{row.name}</strong><p>{row.wins} g‘alaba</p></div><b>{row.xp} XP</b>
      </li>)}</ol> : <p className={styles.muted}>Hali jonli musobaqa natijalari yo‘q.</p>}
    </section>
    <section className={styles.panel}>
      <h2><History size={18} /> Musobaqalar tarixi</h2>
      {lobby.history.length ? <ul className={styles.scores}>{lobby.history.map(row => <li key={row.id}>
        <div><strong>{row.room.category} · {endings[row.outcome ?? ''] ?? 'Yakunlangan'}</strong>
          <p>{row.room.finishedAt ? localDate.format(new Date(row.room.finishedAt)) : ''}
            {row.room.kind === 'bot' ? ' · Bot' : ''} · {row.score} ball</p>
        </div><b>+{row.xp} XP</b>
      </li>)}</ul> : <p className={styles.muted}>Yakunlangan musobaqalaringiz shu yerda chiqadi.</p>}
    </section>
  </aside>;
}

export function BattleArena({ initial }: { initial: Lobby }) {
  const [lobby, setLobby] = useState(initial);
  const [roomId, setRoomId] = useState(initial.active);
  const [room, setRoom] = useState<Room>();
  const [connection, setConnection] = useState(false);
  const [choice, setChoice] = useState<{ roomId: string; round: number; slot: number }>();
  const [remaining, setRemaining] = useState(0);
  const [category, setCategory] = useState<BattleCategory>('Beginner');
  const [difficulty, setDifficulty] = useState<BattleDifficulty>('medium');
  const [capacity, setCapacity] = useState<typeof battleSizes[number]>(2);
  const [code, setCode] = useState('');
  const [peer, setPeer] = useState('');
  const [message, setMessage] = useState<{ text: string; error: boolean }>();
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  const leaveGuard = useRef<string | null>(null);
  const end = useRef<number | null>(null);

  useEffect(() => {
    if (roomId) return;
    const controller = new AbortController();
    let loading = false;
    async function update() {
      if (loading) return;
      loading = true;
      try {
        const response = await fetch('/api/student/battle', { cache: 'no-store', signal: controller.signal });
        if (!response.ok || controller.signal.aborted) return;
        const data = await response.json() as Lobby;
        if (!controller.signal.aborted) setLobby(data);
      } catch { /* A temporary network failure leaves the last known lobby visible. */ }
      finally { loading = false; }
    }
    void update();
    const timer = window.setInterval(() => void update(), 2500);
    return () => { controller.abort(); clearInterval(timer); };
  }, [roomId]);

  useEffect(() => {
    if (!roomId) return;
    const source = new EventSource(`/api/student/battle/${encodeURIComponent(roomId)}`);
    source.onopen = () => setConnection(true);
    source.onerror = () => setConnection(false);
    source.onmessage = event => {
      const state = JSON.parse(event.data) as Room;
      if (leaveGuard.current === state.id) return;
      end.current = state.until === null ? null : performance.now() + state.until - state.serverNow;
      setRemaining(end.current === null ? 0 : Math.ceil(Math.max(0, end.current - performance.now()) / 1000));
      setRoom(state);
      setConnection(true);
      if (state.phase === 'finished' || state.phase === 'closed') source.close();
    };
    source.addEventListener('closed', () => { source.close(); setRoomId(null); setRoom(undefined); });
    const timer = window.setInterval(() => setRemaining(end.current === null ? 0 : Math.ceil(Math.max(0, end.current - performance.now()) / 1000)), 100);
    return () => { source.close(); clearInterval(timer); };
  }, [roomId]);

  async function action(payload: Action) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage(undefined);
    try {
      const response = await fetch('/api/student/battle', { method: 'POST',
        headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      const result = await response.json() as { error?: string; message?: string; roomId?: string };
      if (!response.ok) throw new Error(result.error ?? 'Amal bajarilmadi.');
      if (result.roomId) { leaveGuard.current = null; setRoom(undefined); setRoomId(result.roomId); }
      if (payload.action === 'leave') { leaveGuard.current = payload.roomId; setRoomId(null); setRoom(undefined); }
      if (payload.action === 'answer') setChoice({ roomId: payload.roomId, round: payload.round, slot: payload.choice });
      if (payload.action === 'dismiss') setLobby(data => ({ ...data, invites: data.invites.filter(item => item.id !== payload.roomId) }));
      if (result.message) setMessage({ text: result.message, error: false });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Ulanishda xato yuz berdi.', error: true });
    } finally { busy.current = false; setPending(false); }
  }

  function goBack() {
    if (room?.phase === 'waiting') { void action({ action: 'leave', roomId: room.id }); return; }
    if (roomId) leaveGuard.current = roomId;
    setRoomId(null);
    setRoom(undefined);
    setMessage(undefined);
  }

  const me = room?.players.find(player => player.self);
  const selected = me?.choice ?? (choice?.roomId === room?.id && choice?.round === room?.round ? choice?.slot : undefined);
  const settings = { category, difficulty };
  const feedback = message && <p className={styles.feedback} data-error={message.error} role={message.error ? 'alert' : 'status'}>{message.text}</p>;

  return <div className={styles.arena}>
    <div className={styles.wrap}>
      <header className={styles.top}>
        <Link href="/student/games"><ArrowLeft size={17} /> O‘yin-kulgi</Link>
        <strong><Orbit size={19} /> MARS <span>Battle</span></strong>
        <span><Radio size={15} /> {roomId && !connection ? 'Ulanmoqda' : 'Jonli arena'}</span>
      </header>
      {!roomId ? <div className={styles.columns}>
        <div className={styles.stack}>
          <section className={styles.hero}>
            <div><p><Globe2 size={15} /> BILIM MUSOBAQASI</p><h1>Battle <em>Arena</em></h1>
              <p>Guruhdoshlaringiz bilan yoki jonli raqibga qarshi bilimingizni sinang.</p></div>
          </section>
          {lobby.active && <section className={styles.panel}>
            <h2><Radio size={18} /> Joriy xona</h2>
            <button className={styles.primary} type="button" onClick={() => {
              leaveGuard.current = null; setRoom(undefined); setRoomId(lobby.active);
            }}>Xonaga qaytish <ChevronRight size={16} /></button>
          </section>}
          {lobby.invites.length > 0 && <section className={styles.panel}>
            <h2><UserPlus size={18} /> Xona takliflari</h2>
            <ul className={styles.invites}>{lobby.invites.map(invite => <li key={invite.id} id={'invite-'+invite.id}>
              <div><strong>{invite.category} · {invite.capacity} kishi</strong><p>{battleDifficultyLabels[invite.difficulty as BattleDifficulty]} · {invite.code}</p></div>
              <button className={styles.primary} type="button" disabled={pending} onClick={() => void action({ action: 'join', code: invite.code })}>Qo‘shilish</button>
              <button className={styles.quiet} type="button" disabled={pending} onClick={() => void action({ action: 'dismiss', roomId: invite.id })}>Yopish</button>
            </li>)}</ul>
          </section>}
          <section className={styles.panel}>
            <h2><Code2 size={18} /> Musobaqa sozlamalari</h2>
            <div className={styles.options}>
              <label>Yo‘nalish<select value={category} onChange={event => setCategory(event.target.value as BattleCategory)}>
                {battleCategories.map(item => <option key={item}>{item}</option>)}
              </select></label>
              <label>Qiyinlik<select value={difficulty} onChange={event => setDifficulty(event.target.value as BattleDifficulty)}>
                {battleDifficulties.map(item => <option key={item} value={item}>{battleDifficultyLabels[item]}</option>)}
              </select></label>
              <label>Xona sig‘imi<select value={capacity} onChange={event => setCapacity(Number(event.target.value) as typeof capacity)}>
                {battleSizes.map(item => <option value={item} key={item}>{item === 2 ? '1v1' : `${item} kishi`}</option>)}
              </select></label>
            </div>
            <div className={styles.actions}>
              <button className={styles.primary} type="button" disabled={pending} onClick={() => void action({ action: 'search', ...settings })}><Search size={17} /> 1v1 raqib qidirish</button>
              <button className={styles.secondary} type="button" disabled={pending} onClick={() => void action({ action: 'create', capacity, ...settings })}><Users size={17} /> Xona yaratish</button>
              <button className={styles.secondary} type="button" disabled={pending} onClick={() => void action({ action: 'bot', ...settings })}><Bot size={17} /> Bot bilan mashq</button>
            </div>
          </section>
          <section className={styles.panel}>
            <h2><Shield size={18} /> Kod bilan qo‘shilish</h2>
            <form className={styles.join} onSubmit={event => { event.preventDefault(); void action({ action: 'join', code }); }}>
              <label className={styles.srOnly} htmlFor="battle-code">Xona kodi</label>
              <input id="battle-code" autoCapitalize="characters" autoComplete="off" placeholder="Xona kodi" value={code} maxLength={10} pattern="[A-Fa-f0-9]{10}" required onChange={event => setCode(event.target.value.toUpperCase())} />
              <button className={styles.primary} type="submit" disabled={pending}>Qo‘shilish <ChevronRight size={17} /></button>
            </form>
            {feedback}
          </section>
        </div>
        <Rankings lobby={lobby} />
      </div> : !room ? <section className={styles.panel}><p role="status">Xonaga ulanmoqda…</p><button type="button" className={styles.secondary} onClick={goBack}>Lobbiga qaytish</button></section>
        : <div className={styles.columns}>
          <div className={styles.stack}>
            <div className={styles.roomHead}>
              <div><p className={styles.muted}>{room.category} · {battleDifficultyLabels[room.difficulty as BattleDifficulty]} · {room.kind === 'bot' ? 'Bot mashqi' : `${room.capacity} kishilik xona`}</p>
                <h1>{room.phase === 'waiting' && room.kind === 'queue' ? 'Raqib qidirilmoqda' : 'Battle Arena'}</h1></div>
              <button className={styles.secondary} type="button" disabled={pending} onClick={goBack}>
                <ArrowLeft size={16} /> {room.phase === 'waiting' ? 'Xonani tark etish' : 'Lobbiga qaytish'}
              </button>
            </div>
            {!connection && room.phase !== 'finished' && room.phase !== 'closed' && <p role="status" className={styles.muted}>Jonli aloqa qayta ulanmoqda…</p>}
            {room.phase === 'waiting' && <section className={styles.panel}>
              <h2><Users size={18} /> Ishtirokchilar · {room.players.length}/{room.capacity}</h2>
              <p className={styles.muted}>Xona to‘lganda sanoq boshlanadi.</p>
              {room.kind === 'private' && <>
                <div className={styles.code}>
                  <strong>{room.code}</strong>
                  <button className={styles.secondary} type="button" onClick={async () => {
                    try { await navigator.clipboard.writeText(room.code); setMessage({ text: 'Xona kodi nusxalandi.', error: false }); }
                    catch { setMessage({ text: 'Xona kodini qo‘lda nusxalang.', error: true }); }
                  }}><Copy size={16} /> Nusxalash</button>
                </div>
                {lobby.peers.length > 0 && <form className={styles.join} onSubmit={event => { event.preventDefault(); if (peer) void action({ action: 'invite', roomId: room.id, targetId: peer }); }}>
                  <label className={styles.srOnly} htmlFor="battle-peer">Guruhdosh</label>
                  <select id="battle-peer" value={peer} onChange={event => setPeer(event.target.value)} required>
                    <option value="">Guruhdoshni tanlang</option>
                    {lobby.peers.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                  <button className={styles.primary} type="submit" disabled={pending || !peer}><UserPlus size={16} /> Taklif qilish</button>
                </form>}
              </>}
            </section>}
            {room.phase === 'closed' && <section className={styles.panel}><h2>Xona yopildi</h2><p className={styles.muted}>Yangi musobaqa uchun lobbiga qayting.</p></section>}
            {room.phase === 'countdown' && <section className={`${styles.panel} ${styles.countdown}`} aria-live="polite">
              <Swords size={32} /><strong>{remaining || 1}</strong><p>Tayyorlaning</p>
            </section>}
            {room.question && <section className={styles.panel}>
              <div className={styles.questionHead}><span>Savol {room.round + 1} / {battleTiming.rounds}</span>
                <strong data-urgent={remaining <= 3}><Clock3 size={17} /> {room.phase === 'reveal' ? 'Natija' : remaining+' s'}</strong></div>
              <h2 className={styles.question}>{room.question.prompt}</h2>
              <div className={styles.answers}>
                {room.question.options.map((option, index) => <button key={index} type="button" disabled={room.phase !== 'question' || pending || selected != null || remaining === 0}
                  data-state={room.question!.correct === index ? 'correct' : selected === index ? room.phase === 'reveal' ? 'wrong' : 'picked' : undefined}
                  onClick={() => void action({ action: 'answer', roomId: room.id, round: room.round, choice: index })}>
                  <span>{letters[index]}</span>{option}
                </button>)}
              </div>
              {room.phase === 'question' && selected != null && <p className={styles.muted} role="status">Javob qabul qilindi.</p>}
            </section>}
            {room.phase === 'finished' && <section className={`${styles.panel} ${styles.final}`}>
              <Trophy size={33} /><h2>{endings[me?.outcome ?? ''] ?? 'Musobaqa yakunlandi'}</h2>
              <p>{me?.score ?? 0} ball · +{me?.xp ?? 0} XP</p>
              <p className={styles.muted}>{room.kind === 'bot' ? 'Bot mashqi tarixda saqlandi.' : 'Natija va XP tarixga saqlandi.'}</p>
              <button className={styles.primary} type="button" onClick={goBack}>Yangi musobaqa <ChevronRight size={17} /></button>
            </section>}
            {feedback}
          </div>
          <aside className={styles.stack}>
            <Scores room={room} />
            {['countdown', 'question', 'reveal'].includes(room.phase) && <section className={styles.panel}>
              <h2><Zap size={18} /> Emotsiyalar</h2>
              <div className={styles.emotes}>{(Object.keys(battleEmotes) as BattleEmote[]).map((key, index) =>
                <button type="button" key={key} disabled={pending} aria-label={['Raketa','Uchqun','Qarsak','Yaxshi o‘yin'][index]}
                  onClick={() => void action({ action: 'react', roomId: room.id, reaction: key })}>{battleEmotes[key]}</button>)}</div>
            </section>}
            <section className={styles.panel}><h2><Trophy size={18} /> Jonli o‘yin mukofoti</h2>
              <p className={styles.muted}>G‘alaba {battleRewards.win} XP · durang {battleRewards.draw} XP · mag‘lubiyat {battleRewards.loss} XP. Kamida bitta javob talab qilinadi.</p>
            </section>
          </aside>
        </div>}
    </div>
  </div>;
}
