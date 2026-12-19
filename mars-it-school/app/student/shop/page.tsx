import Image from 'next/image';
import Link from 'next/link';
import { Coins, Gift, Package, Shield, ShoppingBag } from 'lucide-react';
import { getPrisma } from '@/lib/db';
import { orderStates,shopCategories,type ShopKind,type OrderState } from '@/lib/shop-catalog';
import { avatarImage,readAvatar } from '@/lib/student-avatar';
import { getStudentAccount,getStudentGame } from '../data';
import { ShopAction } from './shop-action';
import styles from '../rewards.module.css';

const date=new Intl.DateTimeFormat('uz-Latn-UZ',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tashkent'});
const num=new Intl.NumberFormat('uz-Latn-UZ');

function preview(tone:string){
  const avatar=readAvatar(null);
  if(tone==='violet')avatar.suit='violet';
  else if(tone==='goldbadge')avatar.accessory='goldbadge';
  else if(tone==='orbit'||tone==='aurora')avatar.background=tone;
  else return null;
  return avatarImage(avatar);
}

export default async function StudentShop({searchParams}: {searchParams:Promise<{category?:string;page?:string;order?:string}>}) {
  const [student,query]=await Promise.all([getStudentAccount(),searchParams]);
  const db=getPrisma();
  const category=query.category&&Object.hasOwn(shopCategories,query.category)?query.category as ShopKind:null;
  const page=query.page&&/^\d{1,4}$/.test(query.page)?Math.max(1,Number(query.page)):1;
  const orderId=typeof query.order==='string'?query.order:undefined;
  const orderWhere={studentId:student.id,id:orderId};
  const [game,products,orders,count,shieldCount]=await Promise.all([
    getStudentGame(student.id),
    db.rewardProduct.findMany({where:{...(category?{category}:{}),
      OR:[{active:true},{category:{in:['DECOR','CLOTHING','ACCESSORY']},purchases:{some:{studentId:student.id,status:'FULFILLED'}}}]},
      orderBy:[{category:'asc'},{price:'asc'},{id:'asc'}],
      select:{id:true,name:true,description:true,imageUrl:true,category:true,price:true,tone:true,active:true,stock:true,
        purchases:{where:{studentId:student.id,status:{not:'CANCELLED'}},take:1,select:{id:true}}}}),
    db.coinPurchase.findMany({where:orderWhere,orderBy:[{purchasedAt:'desc'},{id:'desc'}],skip:orderId?0:(page-1)*20,take:20}),
    db.coinPurchase.count({where:orderWhere}),
    db.coinPurchase.count({where:{studentId:student.id,category:'STREAK',status:'FULFILLED',consumedAt:null}}),
  ]);
  const pages=Math.max(1,Math.ceil(count/20));
  const avatar=readAvatar(student.profile?.avatar,game.avatarTone);
  return <div className={styles.stack}>
    <header className={styles.hero}>
      <div><p><ShoppingBag size={18} aria-hidden/> MARS IT School</p><h1>Mars Shop</h1>
        <p>Coin evaziga mahsulotlar, avatar buyumlari va streak himoyasi.</p></div>
      <div className={styles.heroStat}><span><Coins size={17} aria-hidden/> Balans</span>
        <strong>{num.format(game.wallet.balance)} Coin</strong><span>{shieldCount} ta streak himoyasi bor</span></div>
    </header>
    <section className={styles.card}><nav className={styles.tabs} aria-label="Mahsulot toifasi">
      <Link href="/student/shop" aria-current={!category?'page':undefined}>Hammasi</Link>
      {Object.entries(shopCategories).map(([id,label])=><Link href={'/student/shop?category='+id} key={id} aria-current={category===id?'page':undefined}>{label}</Link>)}
    </nav></section>
    {products.length?<div className={styles.products}>{products.map(product=>{
      const wearable=['DECOR','CLOTHING','ACCESSORY'].includes(product.category);
      const owned=product.purchases.length>0&&!['PHYSICAL','STREAK'].includes(product.category);
      const equipped=wearable&&[avatar.background,avatar.suit,avatar.accessory].includes(product.tone as typeof avatar.background);
      const image=product.imageUrl??preview(product.tone);
      const Icon=product.category==='STREAK'?Shield:product.category==='PHYSICAL'?Package:Gift;
      return <article key={product.id} className={styles.product} id={'product-'+product.id}>
        <div className={styles.productImage} data-kind={product.category}>{image?<Image src={image} alt={product.name} fill sizes="(max-width: 640px) 50vw, 240px" unoptimized/>:<Icon size={54} strokeWidth={1.35} aria-hidden/>}</div>
        <div className={styles.productBody}><small>{shopCategories[product.category as ShopKind]}</small><h2>{product.name}</h2><p>{product.description}</p>
          <div className={styles.price}><strong>{num.format(product.price)} Coin</strong><span>{product.active?product.stock+' ta mavjud':'Sotuvda yo‘q'}</span></div>
          <ShopAction productId={product.id} name={product.name} price={product.price} balance={game.wallet.balance}
            stock={product.active?product.stock:0} owned={owned} wearable={wearable} equipped={equipped}/>
        </div>
      </article>;
    })}</div>:<div className={styles.card}><p className={styles.empty}>Bu toifada hozircha mahsulot yo‘q.</p></div>}
    <section className={styles.card} id="buyurtmalar"><h2>Xaridlar tarixi</h2>
      {orders.length?<div className={styles.tableScroll}><table className={styles.table}><thead><tr><th>Mahsulot</th><th>Sana</th><th>Narx</th><th>Holat</th></tr></thead>
        <tbody>{orders.map(order=><tr key={order.id} id={'order-'+order.id}><td><strong>{order.productName}</strong><small>{shopCategories[order.category as ShopKind]}</small></td>
          <td>{date.format(order.purchasedAt)}</td><td>{num.format(order.amount)} Coin</td>
          <td>{order.category==='STREAK'&&order.consumedAt?'Ishlatildi':orderStates[order.status as OrderState]}
            {order.status==='CANCELLED'&&<small>Coin qaytarildi</small>}
            {order.status==='FULFILLED'&&order.deliveryUrl&&<a className={styles.download} href={order.deliveryUrl} rel="noreferrer" target="_blank">Mahsulotni ochish</a>}</td>
        </tr>)}</tbody></table></div>:<p className={styles.empty}>{page===1?'Hali xarid qilmagansiz.':'Bu sahifada yozuvlar yo‘q.'}</p>}
      {pages>1&&<nav className={styles.paging} aria-label="Xarid tarixi sahifalari">
        {page>1&&<Link href={'?'+new URLSearchParams({page:String(Math.min(page-1,pages)),...(category?{category}:{})})+'#buyurtmalar'}>Oldingi</Link>}
        <span>{page} / {pages}</span>
        {page<pages&&<Link href={'?'+new URLSearchParams({page:String(page+1),...(category?{category}:{})})+'#buyurtmalar'}>Keyingi</Link>}
      </nav>}
    </section>
  </div>;
}
