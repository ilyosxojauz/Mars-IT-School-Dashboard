import { requireRole } from '@/lib/session';
import type { TrackingQuery } from '@/lib/education-tracking';
import { EducationTracking } from '@/components/education-tracking';

export default async function Page({searchParams}:{searchParams:Promise<TrackingQuery>}){
  const [,query]=await Promise.all([requireRole('ADMIN'),searchParams]);
  return <EducationTracking view="submissions" query={query}/>;
}
