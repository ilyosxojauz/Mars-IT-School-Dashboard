import type { Prisma, RewardProduct } from '@prisma/client';
import { getPrisma } from './db.ts';
import { lockWallet, walletTotals } from './gamification.ts';
import { MutationError } from './mutations.ts';
import { readAvatar } from './student-avatar.ts';
import { avatarProductTone, nextOrderStates, type ShopKind, type OrderState } from './shop-catalog.ts';

type Tx=Prisma.TransactionClient;
type OrderInput={productId:string;requestId?:string;price?:number};

async function productForUpdate(db:Tx,id:string) {
  await db.$queryRaw`SELECT id FROM "RewardProduct" WHERE id=${id} FOR UPDATE`;
  return db.rewardProduct.findUnique({where:{id}});
}

async function applyAvatarItem(db:Tx,studentId:string,product:RewardProduct) {
  const profile=await db.studentProfile.findUnique({where:{studentId},select:{avatar:true}});
  const avatar=readAvatar(profile?.avatar);
  if(product.category==='DECOR'&&(product.tone==='orbit'||product.tone==='aurora')) {
    avatar.background=product.tone;
    await db.student.update({where:{id:studentId},data:{avatarProductId:product.id}});
  } else if(product.category==='CLOTHING'&&product.tone==='violet')avatar.suit='violet';
  else if(product.category==='ACCESSORY'&&product.tone==='goldbadge')avatar.accessory='goldbadge';
  else throw new MutationError('Bu mahsulot avatarga taqilmaydi.',409);
  await db.studentProfile.upsert({where:{studentId},update:{avatar},create:{studentId,avatar}});
}

export async function buyShopItem(studentId:string,input:OrderInput,legacy=false) {
  return getPrisma().$transaction(async db=>{
    await lockWallet(db,studentId);
    if(input.requestId){
      const prior=await db.coinPurchase.findUnique({where:{studentId_requestId:{studentId,requestId:input.requestId}}});
      if(prior){
        if(prior.productId!==input.productId)throw new MutationError('Bu tasdiqlash kodi boshqa buyurtma uchun ishlatilgan.',409);
        return {orderId:prior.id,message:'Buyurtma allaqachon yozilgan.'};
      }
    }
    const product=await productForUpdate(db,input.productId);
    if(!product||(legacy&&product.category!=='DECOR'))throw new MutationError('Mahsulot topilmadi.',404);
    const repeatable=product.category==='PHYSICAL'||product.category==='STREAK';
    if(!repeatable){
      const owned=await db.coinPurchase.findFirst({where:{studentId,productId:product.id,status:{not:'CANCELLED'}}});
      if(owned){
        if(legacy){await applyAvatarItem(db,studentId,product);return {orderId:owned.id,message:'Profil foni qo‘llandi.'};}
        throw new MutationError('Bu mahsulot sizda bor.',409);
      }
    }
    if(!product.active)throw new MutationError('Mahsulot sotuvda mavjud emas.',404);
    if(input.price!==undefined&&input.price!==product.price)throw new MutationError('Narx o‘zgardi. Sahifani yangilang va qayta tasdiqlang.',409);
    if(product.stock<=0)throw new MutationError('Mahsulot qolmadi.',409);
    if((await walletTotals(db,studentId)).balance<product.price)throw new MutationError('Xarid uchun Coin yetarli emas.',409);
    await db.rewardProduct.update({where:{id:product.id},data:{stock:{decrement:1}}});
    const order=await db.coinPurchase.create({data:{studentId,productId:product.id,requestId:input.requestId,
      productName:product.name,category:product.category,deliveryUrl:product.deliveryUrl,amount:product.price,
      status:product.category==='PHYSICAL'?'PENDING':'FULFILLED'}});
    if(legacy)await applyAvatarItem(db,studentId,product);
    return {orderId:order.id,message:'Xarid qilindi.'};
  });
}

export function equipShopItem(studentId:string,productId:string) {
  return getPrisma().$transaction(async db=>{
    await lockWallet(db,studentId);
    const purchase=await db.coinPurchase.findFirst({where:{studentId,productId,status:'FULFILLED'},include:{product:true}});
    if(!purchase)throw new MutationError('Mahsulotni avval xarid qiling.',403);
    await applyAvatarItem(db,studentId,purchase.product);
    return {message:'Avatar yangilandi.'};
  });
}

type ProductInput={id?:string;name:string;description:string;price:number;category:ShopKind;
  tone:string;imageUrl:string;deliveryUrl:string;stockDelta:number;active:boolean};
export function saveShopProduct(input:ProductInput) {
  const {id,stockDelta,name,description,price,category,tone,imageUrl,deliveryUrl,active}=input;
  const fields={name,description,price,category,tone,imageUrl,deliveryUrl,active};
  const tones=avatarProductTone[fields.category as keyof typeof avatarProductTone] as readonly string[]|undefined;
  if(tones&&!tones.includes(fields.tone))throw new MutationError('Mahsulot uchun avatar variantini tanlang.');
  if(!tones&&fields.tone)throw new MutationError('Bu toifada avatar varianti ishlatilmaydi.');
  if(fields.category==='DIGITAL'&&!fields.deliveryUrl)throw new MutationError('Raqamli mahsulot uchun yetkazish havolasi kerak.');
  if(fields.category!=='DIGITAL'&&fields.deliveryUrl)throw new MutationError('Yetkazish havolasi raqamli mahsulotga tegishli.');
  const data={...fields,imageUrl:fields.imageUrl||null,deliveryUrl:fields.deliveryUrl||null};
  return getPrisma().$transaction(async db=>{
    if(!id){
      if(stockDelta<0)throw new MutationError('Boshlang‘ich qoldiq manfiy bo‘la olmaydi.');
      return db.rewardProduct.create({data:{...data,stock:stockDelta}});
    }
    const product=await productForUpdate(db,id);
    if(!product)throw new MutationError('Mahsulot topilmadi.',404);
    if(product.stock+stockDelta<0||product.stock+stockDelta>1_000_000)throw new MutationError('Yangi qoldiq 0 dan 1 000 000 gacha bo‘lishi kerak.');
    if((product.category!==data.category||product.tone!==data.tone)&&await db.coinPurchase.count({where:{productId:id}}))
      throw new MutationError('Xaridi bor mahsulot toifasi yoki avatar variantini o‘zgartirib bo‘lmaydi.',409);
    return db.rewardProduct.update({where:{id},data:{...data,stock:{increment:stockDelta}}});
  });
}

export async function updateShopOrder(id:string,status:OrderState) {
  return getPrisma().$transaction(async db=>{
    const initial=await db.coinPurchase.findUnique({where:{id},select:{studentId:true}});
    if(!initial)throw new MutationError('Buyurtma topilmadi.',404);
    await lockWallet(db,initial.studentId);
    const order=await db.coinPurchase.findUnique({where:{id}});
    if(!order)throw new MutationError('Buyurtma topilmadi.',404);
    if(order.status===status)return order;
    if(order.category!=='PHYSICAL'||!nextOrderStates(order.status).includes(status))throw new MutationError('Buyurtma holatini bunday o‘zgartirib bo‘lmaydi.',409);
    if(status==='CANCELLED'){
      await db.rewardProduct.update({where:{id:order.productId},data:{stock:{increment:1}}});
      return db.coinPurchase.update({where:{id},data:{status,cancelledAt:new Date()}});
    }
    return db.coinPurchase.update({where:{id},data:{status}});
  });
}
