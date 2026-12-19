'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RotateCcw, RotateCw, Save } from 'lucide-react';
import { drawAvatar, parseAvatar } from '@/lib/avatar-render';
import { avatarFields, avatarOptions, premiumAvatarValues, type StudentAvatar } from '@/lib/student-avatar';
import { AvatarThumb } from '../avatar-thumb';
import base from '../student.module.css';
import styles from './profile.module.css';

type Feedback = { text: string; error: boolean };

function useProfileSave() {
  const router = useRouter();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<Feedback>();
  async function save(options: RequestInit) {
    if (busy.current) return;
    busy.current = true;
    setPending(true);
    setMessage(undefined);
    try {
      const response = await fetch('/api/student/profile', options);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setMessage({ text: result.message, error: false });
      router.refresh();
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : 'Profilni saqlab bo‘lmadi.', error: true });
    } finally {
      busy.current = false;
      setPending(false);
    }
  }
  return { pending, message, save, setMessage };
}

function feedback(message?: Feedback) {
  return message && <p className={styles.feedback} data-error={message.error} role={message.error ? 'alert' : 'status'}>{message.text}</p>;
}

function json(body: object): RequestInit {
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

const perCharacter = new Map<string, Promise<ReturnType<typeof parseAvatar>>>();
function loadModel(character: StudentAvatar['character']) {
  let model = perCharacter.get(character);
  if (!model) {
    model = fetch(`/avatars/${character}.glb`).then(response => {
      if (!response.ok) throw new Error('Model yuklanmadi');
      return response.arrayBuffer();
    }).then(parseAvatar).catch(error => { perCharacter.delete(character); throw error; });
    perCharacter.set(character, model);
  }
  return model;
}

function Viewer({ avatar }: { avatar: StudentAvatar }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; angle: number } | null>(null);
  const [model, setModel] = useState<{ character: StudentAvatar['character']; parts: ReturnType<typeof parseAvatar> }>();
  const [angle, setAngle] = useState(20);
  const [failed, setFailed] = useState(false);
  const size = 340;
  const ready = model?.character === avatar.character;

  useEffect(() => {
    let current = true;
    loadModel(avatar.character).then(parts => {
      if (current) { setFailed(false); setModel({ character: avatar.character, parts }); }
    }).catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [avatar.character]);

  useEffect(() => {
    const context = canvas.current?.getContext('2d', { alpha: false });
    if (!context || !ready) return;
    const frame = requestAnimationFrame(() => {
      const pixels = drawAvatar(model.parts, avatar, angle * Math.PI / 180, size);
      context.putImageData(new ImageData(pixels, size, size), 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [angle, avatar, model, ready]);

  const rotate = (value: number) => setAngle(((value % 360) + 360) % 360);
  return <div className={styles.viewer}>
    <div className={styles.stage}>
      {ready ? <canvas ref={canvas} width={size} height={size} role="img" aria-label={`3D avatar, ${Math.round(angle)} daraja`}
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, angle };
        }}
        onPointerMove={event => { if (drag.current) rotate(drag.current.angle + (event.clientX - drag.current.x) * 1.35); }}
        onLostPointerCapture={() => { drag.current = null; }} />
        : <AvatarThumb avatar={avatar} size={152} />}
    </div>
    {failed && <p className={styles.muted} role="status">3D ko‘rinish yuklanmadi. Avatar rasmi ko‘rsatilmoqda.</p>}
    <div className={styles.rotate}>
      <button type="button" onClick={() => rotate(angle - 30)} aria-label="Chapga 30 daraja burish"><RotateCcw size={17} aria-hidden="true" /></button>
      <input type="range" min={0} max={359} value={Math.round(angle) % 360}
        aria-label="Avatarni 360 daraja aylantirish" onChange={event => rotate(Number(event.currentTarget.value))} />
      <button type="button" onClick={() => rotate(angle + 30)} aria-label="O‘ngga 30 daraja burish"><RotateCw size={17} aria-hidden="true" /></button>
    </div>
  </div>;
}

const fieldLabels: Record<keyof StudentAvatar, string> = {
  character: 'Personaj', hat: 'Bosh kiyim', suit: 'Kiyim', shoes: 'Oyoq kiyim', accessory: 'Aksessuar', background: 'Orqa fon',
};

export function AvatarStudio({ initial, owned }: { initial: StudentAvatar; owned: string[] }) {
  const [avatar, setAvatar] = useState(initial);
  const { pending, save, message } = useProfileSave();
  return <div className={styles.studio}>
    <Viewer avatar={avatar} />
    <form method="post" className={styles.options} onSubmit={event => { event.preventDefault(); void save(json({ action: 'avatar', avatar })); }}>
      {avatarFields.map(field => <label key={field}>{fieldLabels[field]}
        <select value={avatar[field]} onChange={event => setAvatar({ ...avatar, [field]: event.currentTarget.value })}>
          {Object.entries(avatarOptions[field]).filter(([id]) => !premiumAvatarValues[field]?.includes(id) || owned.includes(id))
            .map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>)}
      <button className={base.primary} type="submit" disabled={pending}><Save size={16} aria-hidden="true" /> 3D avatarni saqlash</button>
      {feedback(message)}
    </form>
  </div>;
}

export function ProfileEdit({ bio, hasPhoto }: { bio: string; hasPhoto: boolean }) {
  const biography = useProfileSave();
  const photo = useProfileSave();
  return <div className={styles.editForms}>
    <form method="post" className={styles.options} onSubmit={event => {
      event.preventDefault();
      const value = new FormData(event.currentTarget).get('bio');
      void biography.save(json({ action: 'bio', bio: String(value ?? '') }));
    }}>
      <label>Bio<textarea name="bio" maxLength={500} rows={4} defaultValue={bio} /></label>
      <button type="submit" className={base.primary} disabled={biography.pending}>Bioni saqlash</button>
      {feedback(biography.message)}
    </form>
    <form method="post" className={styles.options} onSubmit={event => {
      event.preventDefault();
      const file = new FormData(event.currentTarget).get('photo');
      if (!(file instanceof File) || !file.size || file.size > 4 * 1024 * 1024) {
        photo.setMessage({ text: '4 MB gacha rasm tanlang.', error: true });
        return;
      }
      void photo.save({ method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: file });
    }}>
      <label>Profil rasmi (JPEG, PNG, WebP)<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
      <button type="submit" className={base.primary} disabled={photo.pending}>Rasmni saqlash</button>
      {hasPhoto && <button className={styles.secondary} type="button" disabled={photo.pending}
        onClick={() => void photo.save(json({ action: 'remove-photo' }))}>Rasmni olib tashlash</button>}
      {feedback(photo.message)}
    </form>
  </div>;
}
