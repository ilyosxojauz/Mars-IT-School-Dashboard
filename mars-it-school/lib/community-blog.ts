import type { Prisma } from '@prisma/client';
import { getPrisma } from './db.ts';
import { today } from './entities.ts';
import { MutationError } from './mutations.ts';

const author={select:{id:true,firstName:true,lastName:true,profile:{select:{avatar:true}}}} as const;
const comments=(take?:number) => ({
  where:{hidden:false,parentId:null},
  orderBy:[{createdAt:'desc' as const},{id:'desc' as const}],take,
  include:{author,replies:{where:{hidden:false},orderBy:{createdAt:'asc' as const},include:{author}}},
});

function postOptions(studentId:string,single:boolean) {
  return {author,group:{select:{id:true,name:true,branch:{select:{name:true}}}},
    image:{select:{postId:true}},likes:{where:{studentId},select:{studentId:true}},
    comments:comments(single?undefined:8),
    _count:{select:{likes:true,comments:{where:{hidden:false,OR:[{parentId:null},{parent:{hidden:false}}]}}}},
  } satisfies Prisma.CommunityPostInclude;
}

export function activeMembership(studentId:string) {
  const date=today();
  return {studentId,joinedAt:{lte:date},OR:[{leftAt:null},{leftAt:{gte:date}}]};
}

export async function blogFeed(studentId:string,input:{p?:string;sort?:string;scope?:string;post?:string}) {
  const db=getPrisma();
  const [groups,branches]=await Promise.all([
    db.group.findMany({where:{enrollmentRecords:{some:activeMembership(studentId)}},select:{id:true,name:true},orderBy:{name:'asc'}}),
    db.branch.findMany({select:{id:true,name:true},orderBy:{name:'asc'}}),
  ]);
  // Posts are visible to signed-in students across the center. Group and branch are feed filters.
  const scope=typeof input.scope==='string'?input.scope.slice(0,100):'';
  const id=typeof input.post==='string'&&input.post.length<=80?input.post:null;
  const group=scope.startsWith('group:')?scope.slice(6):null;
  const branch=scope.startsWith('branch:')&&branches.some(item=>'branch:'+item.id===scope)?scope.slice(7):null;
  const page=input.p&&/^\d{1,4}$/.test(input.p)?Math.max(1,Number(input.p)):1;
  const top=input.sort==='top';
  const where:Prisma.CommunityPostWhereInput={hidden:false,...(id?{id}:group?{groupId:group}:branch?{group:{branchId:branch}}:{})};
  const [posts,total,filterGroups]=await Promise.all([
    db.communityPost.findMany({where,include:postOptions(studentId,Boolean(id)),skip:id?0:(page-1)*10,take:id?1:10,
      orderBy:[...(top?[{likes:{_count:'desc' as const}}]:[]),{createdAt:'desc'},{id:'desc'}]}),
    db.communityPost.count({where}),
    db.group.findMany({where:{communityPosts:{some:{hidden:false}}},select:{id:true,name:true},orderBy:{name:'asc'}}),
  ]);
  return {posts,total,page,top,scope:group?'group:'+group:branch?'branch:'+branch:'',branches,groups,filterGroups};
}

export async function createCommunityPost(studentId:string,input:{title:string;body:string;projectUrl?:string;groupId?:string},image?:Uint8Array<ArrayBuffer>) {
  const db=getPrisma();
  if(input.groupId&&!await db.enrollment.findFirst({where:{...activeMembership(studentId),groupId:input.groupId},select:{id:true}}))
    throw new MutationError('Post uchun faol guruhingizni tanlang.',403);
  const post=await db.communityPost.create({data:{...input,authorId:studentId,...(image?{image:{create:{data:image}}}:{})},select:{id:true}});
  return {id:post.id,message:'Post e’lon qilindi.'};
}

type BlogAction={action:'like';postId:string;liked:boolean}
  |{action:'comment';postId:string;parentId?:string;body:string}
  |{action:'report';postId:string;commentId?:string;reason:string};
export function mutateBlog(studentId:string,input:BlogAction) {
  return getPrisma().$transaction(async db=>{
    await db.$queryRaw`SELECT id FROM "CommunityPost" WHERE id=${input.postId} FOR UPDATE`;
    const post=await db.communityPost.findUnique({where:{id:input.postId,hidden:false},select:{id:true}});
    if(!post)throw new MutationError('Post topilmadi.',404);
    if(input.action==='like'){
      if(input.liked)await db.communityLike.createMany({data:{postId:post.id,studentId},skipDuplicates:true});
      else await db.communityLike.deleteMany({where:{postId:post.id,studentId}});
      return {message:input.liked?'Post yoqtirildi.':'Like olib tashlandi.'};
    }
    if(input.action==='comment'){
      if(input.parentId&&!await db.communityComment.findFirst({
        where:{id:input.parentId,postId:post.id,hidden:false,parentId:null},select:{id:true},
      }))throw new MutationError('Javob beriladigan izoh topilmadi.',404);
      await db.communityComment.create({data:{postId:post.id,authorId:studentId,parentId:input.parentId,body:input.body}});
      return {message:'Izoh saqlandi.'};
    }
    if(input.commentId&&!await db.communityComment.findFirst({where:{
      id:input.commentId,postId:post.id,hidden:false,OR:[{parentId:null},{parent:{hidden:false}}],
    },select:{id:true}}))throw new MutationError('Izoh topilmadi.',404);
    await db.communityReport.createMany({data:{postId:post.id,commentId:input.commentId,reporterId:studentId,
      target:input.commentId?'comment:'+input.commentId:'post:'+post.id,reason:input.reason},skipDuplicates:true});
    return {message:'Shikoyat moderatsiya uchun qabul qilindi.'};
  });
}

export function moderateBlog(input:{postId:string;commentId?:string;hidden:boolean}|{reportId:string;hide:boolean},actor?:string) {
  return getPrisma().$transaction(async db=>{
    if(actor)await db.$queryRaw`SELECT set_config('mars.notification_actor',${actor},true)`;
    const report='reportId' in input?await db.communityReport.findUnique({where:{id:input.reportId}}):null;
    if('reportId' in input&&!report)throw new MutationError('Shikoyat topilmadi.',404);
    const postId='postId' in input?input.postId:report!.postId;
    const commentId='postId' in input?input.commentId:report!.commentId;
    await db.$queryRaw`SELECT id FROM "CommunityPost" WHERE id=${postId} FOR UPDATE`;
    if(report&&(await db.communityReport.findUnique({where:{id:report.id},select:{status:true}}))?.status!=='OPEN')
      return {message:'Shikoyat allaqachon ko‘rib chiqilgan.'};
    const hidden='hidden' in input?input.hidden:input.hide;
    if('hidden' in input||hidden){
      const changed=commentId?await db.communityComment.updateMany({where:{id:commentId,postId},data:{hidden}}):
        await db.communityPost.updateMany({where:{id:postId},data:{hidden}});
      if(!changed.count)throw new MutationError('Kontent topilmadi.',404);
    }
    if(report)await db.communityReport.update({where:{id:report.id},data:{status:hidden?'HIDDEN':'DISMISSED',resolvedAt:new Date()}});
    return {message:'Moderatsiya saqlandi.'};
  });
}
