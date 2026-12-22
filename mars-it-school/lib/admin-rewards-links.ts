import type { RewardEntry } from './gamification.ts';

export function adminRewardsHref(query:Record<string,string>={}){
  const params=new URLSearchParams(Object.entries(query).filter(([,value])=>value));
  return '/gamification'+(params.size?'?'+params:'');
}
export function rewardSourceHref(entry:RewardEntry,studentId:string,view:'coins'|'xp',month:string){
  const {source,sourceId,enrollmentId,groupId,date,id}=entry;
  if((source==='attendance'||source==='teacher')&&groupId&&enrollmentId){
    return '/attendance?'+new URLSearchParams({group:groupId,date})+'#enrollment-'+encodeURIComponent(enrollmentId);
  }
  if(source==='homework'&&enrollmentId){
    return '/submissions?'+new URLSearchParams({task:sourceId,enrollment:enrollmentId});
  }
  if(source==='lesson'&&groupId){
    return '/groups?'+new URLSearchParams({profile:groupId,tab:'curriculum',item:sourceId})+'#lesson-'+encodeURIComponent(sourceId);
  }
  if(source==='daily'||source==='streak'){
    return adminRewardsHref({view:source==='daily'?'daily':'streak',student:studentId,date,month})+(source==='streak'?'#day-'+date:'');
  }
  if(source==='purchase'||source==='refund'){
    return '/mars-shop?'+new URLSearchParams({order:sourceId})+'#order-'+encodeURIComponent(sourceId);
  }
  return adminRewardsHref({view,student:studentId,month,item:id})+'#reward-detail';
}
