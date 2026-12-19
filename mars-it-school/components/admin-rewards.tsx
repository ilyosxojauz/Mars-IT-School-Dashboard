'use client';

import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { avatarProductTone, nextOrderStates, orderStates, shopCategories, type ShopKind } from '@/lib/shop-catalog';

type Product={id:string;name:string;description:string;price:number;category:string;tone:string;stock:number;active:boolean;imageUrl:string|null;deliveryUrl:string|null};
type Branch={id:string;name:string};
type Group={id:string;name:string;branchId:string|null};

function AdminForm({label,children,action}: {label:string;children:ReactNode;action:(data:FormData)=>object;}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const router=useRouter();
  return <form className="dialog-body" onSubmit={async event=>{
    event.preventDefault();
    if(busy)return;
    const form=event.currentTarget;
    setBusy(true);setMessage('');setError('');
    try{
      const response=await fetch('/api/admin/shop',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(action(new FormData(form)))});
      const result=await response.json();
      if(!response.ok)throw Error(result.error??'Saqlab bo‘lmadi.');
      setMessage(result.message);
      const delta=form.elements.namedItem('stockDelta');
      if(delta instanceof HTMLInputElement)delta.value='0';
      router.refresh();
    }catch(error){setError(error instanceof Error?error.message:'Saqlab bo‘lmadi.');}
    finally{setBusy(false);}
  }}>
    {children}
    <div><button type="submit" className="primary-button" disabled={busy}>{busy?'Saqlanmoqda…':label}</button></div>
    {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  </form>;
}

const value=(form:FormData,name:string)=>String(form.get(name)??'');
export function AdminProductForm({product}: {product?:Product}) {
  const [category,setCategory]=useState<ShopKind>((product?.category??'PHYSICAL') as ShopKind);
  const tones=avatarProductTone[category as keyof typeof avatarProductTone] as readonly string[]|undefined;
  return <AdminForm label={product?'Saqlash':'Mahsulotni yaratish'} action={form=>({
    action:'product',...(product?{id:product.id}:{}),category,name:value(form,'name'),description:value(form,'description'),
    price:Number(form.get('price')),stockDelta:Number(form.get('stockDelta')),active:form.get('active')==='yes',
    tone:value(form,'tone'),imageUrl:value(form,'imageUrl'),deliveryUrl:value(form,'deliveryUrl'),
  })}>
    <div className="settings-grid">
      <label className="field">Nomi<input name="name" required minLength={2} maxLength={90} defaultValue={product?.name}/></label>
      <label className="field">Toifa<select value={category} onChange={event=>setCategory(event.target.value as ShopKind)}>
        {Object.entries(shopCategories).map(([key,name])=><option key={key} value={key}>{name}</option>)}
      </select></label>
      <label className="field">Coin narxi<input name="price" type="number" min={1} max={100000} required defaultValue={product?.price}/></label>
      <label className="field">{product?'Qoldiqni o‘zgartirish (±)':'Boshlang‘ich qoldiq'}
        <input name="stockDelta" type="number" min={product?-product.stock:0} max={1000000} required defaultValue={0}/></label>
      <label className="field">Rasm havolasi<input name="imageUrl" maxLength={500} placeholder="https://…" defaultValue={product?.imageUrl??''}/></label>
      {category==='DIGITAL'&&<label className="field">Mahsulotni olish havolasi
        <input name="deliveryUrl" required maxLength={500} placeholder="https://…" defaultValue={product?.deliveryUrl??''}/></label>}
      {tones&&<label className="field">Avatar varianti<select name="tone" key={category} defaultValue={product?.tone||tones[0]}>
        {tones.map(tone=><option key={tone} value={tone}>{tone}</option>)}</select></label>}
      <label className="field">Holat<select name="active" defaultValue={product?.active===false?'no':'yes'}><option value="yes">Sotuvda</option><option value="no">Arxivlangan</option></select></label>
    </div>
    <label className="field">Tavsif<textarea name="description" maxLength={300} defaultValue={product?.description??''}/></label>
  </AdminForm>;
}
export function AdminOrderForm({id,status}: {id:string;status:string}) {
  const choices=nextOrderStates(status);
  if(!choices.length)return null;
  return <AdminForm label="Holatni saqlash" action={form=>({action:'order',id,status:value(form,'status')})}>
    <label className="field">Yangi holat<select name="status">{choices.map(next=><option key={next} value={next}>{orderStates[next]}</option>)}</select></label>
  </AdminForm>;
}
export function AdminBranchForm({branch}: {branch?:Branch}) {
  return <AdminForm label={branch?'Nomni saqlash':'Filial qo‘shish'} action={form=>({action:'branch',...(branch?{id:branch.id}:{}),name:value(form,'name')})}>
    <label className="field">Filial nomi<input name="name" minLength={2} maxLength={90} required defaultValue={branch?.name}/></label>
  </AdminForm>;
}
export function AssignBranchForm({group,branches}: {group:Group;branches:Branch[]}) {
  return <AdminForm label="Filialni saqlash" action={form=>({action:'assign',groupId:group.id,branchId:value(form,'branchId')||null})}>
    <label className="field">{group.name}<select name="branchId" defaultValue={group.branchId??''}>
      <option value="">Filial biriktirilmagan</option>{branches.map(branch=><option key={branch.id} value={branch.id}>{branch.name}</option>)}
    </select></label>
  </AdminForm>;
}
