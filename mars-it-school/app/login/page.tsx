import { Orbit } from 'lucide-react';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth-form';
import { getSessionUser, roleHome } from '@/lib/session';

export default async function LoginPage() {
  const user=await getSessionUser();
  if (user) redirect(roleHome(user.role));
  return <main className="login-screen">
    <section className="login-card">
      <div className="brand"><span className="brand-icon"><Orbit size={22}/></span><span><b>MARS<span className="brand-dot">.</span></b><small>IT SCHOOL</small></span></div>
      <h1>Tizimga kirish</h1>
      <AuthForm mode="login"/>
    </section>
  </main>;
}
