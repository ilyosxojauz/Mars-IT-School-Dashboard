import Image from 'next/image';
import { avatarImage, type StudentAvatar } from '@/lib/student-avatar';
import styles from './profile/profile.module.css';

export function AvatarThumb({ avatar, size = 36 }: { avatar: StudentAvatar; size?: number }) {
  return <Image className={styles.thumb} src={avatarImage(avatar)} unoptimized alt="" width={size} height={size} />;
}
