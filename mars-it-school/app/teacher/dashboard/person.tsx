import styles from './teacher.module.css';

export function Person({ name, description, compact }: { name: string; description?: string; compact?: boolean }) {
  const initials = name.trim().split(/\s+/u).slice(0, 2).map(part => Array.from(part)[0]).join('');
  return (
    <span className={styles.person} data-compact={compact || undefined}>
      <span className={styles.avatar} aria-hidden="true">{initials}</span>
      <span className={styles.personText}>
        <strong>{name}</strong>
        {description && <small>{description}</small>}
      </span>
    </span>
  );
}
