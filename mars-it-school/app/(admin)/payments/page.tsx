import { requireRole } from '@/lib/session';
import { FinancePage } from '@/components/finance-page';
import type { FinanceQuery } from '@/lib/finance';

export default async function Page({searchParams}:{searchParams:Promise<FinanceQuery>}){
  const [,query]=await Promise.all([requireRole('ADMIN'),searchParams]);
  return <FinancePage query={query}/>;
}
