import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft,Award } from 'lucide-react';
import { getPrisma } from '@/lib/db';
import { getSchoolSettings } from '@/lib/settings';
import { communityDate } from '@/lib/community-rules';
import { getStudentAccount } from '../../../data';
import { PrintCertificate } from './print';
import styles from '../../../community.module.css';

export default async function CertificatePage({params}:{params:Promise<{id:string}>}){
  const [student,{id},settings]=await Promise.all([getStudentAccount(),params,getSchoolSettings()]);
  const certificate=await getPrisma().studentCertificate.findUnique({where:{id,studentId:student.id,revokedAt:null,
    hackEntry:{contest:{resultsAt:{not:null}}}},include:{hackEntry:{include:{contest:{select:{id:true,title:true,status:true}}}}}});
  if(!certificate?.hackEntry)notFound();
  const entry=certificate.hackEntry;
  return <div className={styles.stack}>
    <nav className={styles.actions} data-certificate-controls>
      <Link className={styles.link} href={entry.contest.status==='PUBLISHED'?'/student/hackathon/'+entry.contest.id:'/student/hackathon'}><ArrowLeft size={16} aria-hidden/> Tanlovlarga qaytish</Link>
      <PrintCertificate/>
    </nav>
    <article className={styles.certificate} data-print-certificate>
      <Award size={48} aria-hidden/><p>{settings.schoolName}</p><h1>Ishtirok sertifikati</h1>
      <h2>{student.firstName+' '+student.lastName}</h2>
      <p>{entry.contest.title} tanlovida «{entry.title}» loyihasi bilan ishtirok etdi.</p>
      <p>{communityDate.format(certificate.issuedAt)} · Sertifikat raqami {certificate.id}</p>
    </article>
  </div>;
}
