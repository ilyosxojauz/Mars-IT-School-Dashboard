import { Orbit } from 'lucide-react';
import { LogoutButton } from './auth-form';

export function PortalHeader({schoolName}:{schoolName:string}) {
  return <header className="topbar student-topbar">
    <div className="breadcrumbs"><span className="brand-icon"><Orbit size={21}/></span><strong className="school-name">{schoolName}</strong></div>
    <LogoutButton/>
  </header>;
}
