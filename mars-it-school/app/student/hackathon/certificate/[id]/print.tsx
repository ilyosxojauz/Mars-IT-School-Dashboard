'use client';
import styles from '../../../community.module.css';

export function PrintCertificate(){
  return <button type="button" className={styles.button} onClick={()=>window.print()}>Chop etish yoki PDF saqlash</button>;
}
