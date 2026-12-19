import { redirect } from 'next/navigation';
import { studentHref } from './navigation';

export default function StudentIndex() {
  redirect(studentHref('dashboard'));
}
