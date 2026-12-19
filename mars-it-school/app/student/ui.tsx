import type { ReactNode } from 'react';
import styles from './student.module.css';

export function PageHeading({ title, description }: { title: string; description?: string }) {
  return <div className={styles.pageHeading}><h1>{title}</h1>{description && <p>{description}</p>}</div>;
}

export function RecordTable({ title, id, columns, rows, empty }: {
  title: string; id: string; columns: string[]; rows: { id: string; cells: ReactNode[] }[]; empty: string;
}) {
  return (
    <section className={styles.card} id={id} aria-labelledby={`${id}-title`}>
      <div className={styles.cardHead}><h2 id={`${id}-title`}>{title}</h2></div>
      {rows.length ? (
        <div className={styles.tableScroll} tabIndex={0} role="region" aria-labelledby={`${id}-title`}>
          <table>
            <thead><tr>{columns.map(column => <th key={column} scope="col">{column}</th>)}</tr></thead>
            <tbody>{rows.map(row => <tr key={row.id} id={row.id}>
              {row.cells.map((cell, index) => <td key={columns[index]}>{cell}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
      ) : <p className={styles.empty}>{empty}</p>}
    </section>
  );
}
