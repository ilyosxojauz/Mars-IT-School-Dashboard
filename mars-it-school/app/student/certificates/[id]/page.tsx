import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft,Award } from 'lucide-react';
import { getPrisma } from '@/lib/db';
import { getSchoolSettings } from '@/lib/settings';
import { communityDate } from '@/lib/community-rules';
import { getStudentAccount } from '../../data';
import { PrintCertificate } from '../../hackathon/certificate/[id]/print';
import styles from '../../community.module.css';

export default async function CourseCertificate({params}:{params:Promise<{id:string}>}){
  const [student,{id},settings]=await Promise.all([getStudentAccount(),params,getSchoolSettings()]);
  const certificate=await getPrisma().studentCertificate.findUnique({
    where:{id,studentId:student.id,revokedAt:null,courseId:{not:null}},
    select:{id:true,title:true,issuedAt:true,verificationUrl:true,course:{select:{name:true}}},
  });
  if(!certificate?.course)notFound();
  const verification=certificate.verificationUrl?.startsWith('https://')?certificate.verificationUrl:null;
  return <div className={styles.stack}>
    <nav className={styles.actions} data-certificate-controls>
      <Link className={styles.link} href="/student/profile#certificates"><ArrowLeft size={16} aria-hidden/> Profilga qaytish</Link>
      <PrintCertificate/>
    </nav>
    <article className={styles.certificate} data-print-certificate>
      <Award size={48} aria-hidden/><p>{settings.schoolName}</p><h1>{certificate.title}</h1>
      <h2>{student.firstName+' '+student.lastName}</h2>
      <p>{certificate.course.name}</p><p>{communityDate.format(certificate.issuedAt)} · Sertifikat raqami {certificate.id}</p>
      {verification&&<a className={styles.link} href={verification} target="_blank" rel="noopener noreferrer">Tekshirish havolasi</a>}
    </article>
  </div>;
}
