import type { Metadata } from 'next';
import './globals.css';
export const metadata:Metadata = { title:'MARS IT School | CRM',description:'MARS IT School boshqaruv tizimi' };
export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="uz"><body>{children}</body></html>;
}
