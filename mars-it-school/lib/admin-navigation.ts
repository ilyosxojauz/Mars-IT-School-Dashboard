import {
  Bell,BookOpen,Building2,CalendarCheck,CalendarDays,ChartNoAxesCombined,Coins,Gamepad2,GraduationCap,
  LayoutDashboard,Mail,Megaphone,MessagesSquare,Presentation,Settings,ShoppingBag,UserRound,Users,Wallet,
  type LucideIcon,
} from 'lucide-react';

type LinkItem={href:string;label:string;icon:LucideIcon};
export const adminNavigation:{label:string;icon:LucideIcon;links:LinkItem[]}[]=[
  {label:'Bosh sahifa',icon:LayoutDashboard,links:[{href:'/',label:'Bosh sahifa',icon:LayoutDashboard}]},
  {label:'Odamlar',icon:Users,links:[
    {href:'/students',label:'O‘quvchilar',icon:GraduationCap},
    {href:'/teachers',label:'Ustozlar',icon:Presentation},
    {href:'/parents',label:'Ota-onalar',icon:UserRound},
  ]},
  {label:'Ta’lim',icon:BookOpen,links:[
    {href:'/branches',label:'Filiallar',icon:Building2},
    {href:'/courses',label:'Kurslar',icon:BookOpen},
    {href:'/groups',label:'Guruhlar',icon:Users},
    {href:'/daily',label:'Dars jadvali',icon:CalendarDays},
    {href:'/attendance',label:'Davomat',icon:CalendarCheck},
  ]},
  {label:'Moliya',icon:Wallet,links:[{href:'/payments',label:'To‘lovlar',icon:Wallet}]},
  {label:'Coin, XP va reyting',icon:Coins,links:[]},
  {label:'O‘yinlar va Algo',icon:Gamepad2,links:[]},
  {label:'Mars Shop',icon:ShoppingBag,links:[{href:'/mars-shop',label:'Mars Shop',icon:ShoppingBag}]},
  {label:'Hamjamiyat',icon:MessagesSquare,links:[{href:'/community',label:'Hamjamiyat',icon:MessagesSquare}]},
  {label:'Aloqa',icon:Mail,links:[
    {href:'/announcements',label:'E’lonlar',icon:Megaphone},
    {href:'/notifications',label:'Bildirishnomalar',icon:Bell},
  ]},
  {label:'Hisobotlar',icon:ChartNoAxesCombined,links:[{href:'/analytics',label:'Analitika',icon:ChartNoAxesCombined}]},
  {label:'Sozlamalar',icon:Settings,links:[{href:'/settings',label:'Markaz sozlamalari',icon:Settings}]},
];
