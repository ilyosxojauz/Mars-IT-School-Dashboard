import Link from 'next/link';
import { AdminOrderForm,AdminProductForm } from '@/components/admin-rewards';
import { requireRole } from '@/lib/session';
import { getPrisma } from '@/lib/db';
import { orderStates,shopCategories,type OrderState,type ShopKind } from '@/lib/shop-catalog';

const date=new Intl.DateTimeFormat('uz-Latn-UZ',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Tashkent'});
export default async function AdminShop({searchParams}: {searchParams:Promise<{page?:string;status?:string;order?:string}>}) {
  await requireRole('ADMIN');
  const db=getPrisma(), query=await searchParams;
  const status=query.status&&Object.hasOwn(orderStates,query.status)?query.status:null;
  const page=query.page&&/^\d{1,4}$/.test(query.page)?Math.max(1,Number(query.page)):1;
  const orderId=typeof query.order==='string'?query.order:undefined;
  const where={status:status??undefined,id:orderId};
  const [products,orders,total]=await Promise.all([
    db.rewardProduct.findMany({orderBy:[{active:'desc'},{name:'asc'}]}),
    db.coinPurchase.findMany({where,include:{student:{select:{firstName:true,lastName:true}}},
      orderBy:[{purchasedAt:'desc'},{id:'desc'}],skip:orderId?0:(page-1)*25,take:25}),
    db.coinPurchase.count({where}),
  ]);
  const pages=Math.max(1,Math.ceil(total/25));
  const href=(target:number)=>'/mars-shop?'+new URLSearchParams({page:String(target),...(status?{status}:{})})+'#orders-admin';
  return <>
    <div className="page-heading"><div><h1>Mars Shop</h1><p>Mahsulotlar, ombor qoldig‘i va buyurtmalar.</p></div></div>
    <section className="panel"><div className="panel-header"><h2>Yangi mahsulot</h2></div><AdminProductForm/></section>
    <section className="panel"><div className="panel-header"><h2>Mahsulotlar</h2><span>{products.length} ta</span></div>
      {!products.length&&<p className="empty">Mahsulotlar hali yo‘q.</p>}
      {products.map(product=><details className="dialog-body" key={product.id} id={'product-'+product.id}>
        <summary>{product.name} · {shopCategories[product.category as ShopKind]} · {product.price} Coin · {product.stock} ta{!product.active?' · Arxivlangan':''}</summary>
        <AdminProductForm product={product}/>
      </details>)}
    </section>
    <section className="panel" id="orders-admin"><div className="panel-header"><h2>Buyurtmalar</h2><span>{total} ta</span></div>
      <form className="dialog-body"><label className="field">Holat bo‘yicha
        <select name="status" defaultValue={status??''}><option value="">Barchasi</option>
          {Object.entries(orderStates).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
        <div><button className="secondary-button">Filtrlash</button></div></form>
      {orders.length?<div className="table-scroll"><table><thead><tr><th>Mahsulot</th><th>O‘quvchi</th><th>Sana</th><th>Narx</th><th>Holat</th><th>Amal</th></tr></thead>
        <tbody>{orders.map(order=><tr key={order.id} id={'order-'+order.id}>
          <td>{order.productName}</td><td>{order.student.firstName+' '+order.student.lastName}</td>
          <td>{date.format(order.purchasedAt)}</td><td>{order.amount} Coin</td>
          <td>{orderStates[order.status as OrderState]}{order.consumedAt?' · Ishlatildi':''}</td>
          <td>{order.category==='PHYSICAL'&&<AdminOrderForm id={order.id} status={order.status}/>}</td>
        </tr>)}</tbody></table></div>:<p className="empty">Bu holatda buyurtma yo‘q.</p>}
      {pages>1&&<div className="dialog-body">{page>1&&<Link href={href(Math.min(page-1,pages))}>Oldingi</Link>}
        <span>{page} / {pages}</span>{page<pages&&<Link href={href(page+1)}>Keyingi</Link>}</div>}
    </section>
  </>;
}
