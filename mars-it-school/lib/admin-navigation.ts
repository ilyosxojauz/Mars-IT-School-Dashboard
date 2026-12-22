import {
  Award,Bell,BookOpen,Building2,CalendarCheck,CalendarDays,ChartNoAxesCombined,ClipboardList,Coins,Files,Gamepad2,GraduationCap,
  Code2,Inbox,Keyboard,LayoutDashboard,Mail,Megaphone,MessagesSquare,Presentation,Settings,ShoppingBag,Swords,UserRound,Users,Wallet,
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
    {href:'/assignments',label:'Topshiriqlar',icon:ClipboardList},
    {href:'/submissions',label:'Topshirilgan ishlar',icon:Inbox},
    {href:'/materials',label:'O‘quv materiallari',icon:Files},
    {href:'/certificates',label:'Sertifikatlar',icon:Award},
  ]},
  {label:'Moliya',icon:Wallet,links:[{href:'/payments',label:'To‘lovlar',icon:Wallet}]},
  {label:'Coin, XP va reyting',icon:Coins,links:[{href:'/gamification',label:'Coin, XP va reyting',icon:Coins}]},
  {label:'O‘yinlar va Algo',icon:Gamepad2,links:[
    {href:'/typing-arena',label:'Typing Arena',icon:Keyboard},
    {href:'/battle-arena',label:'Battle Arena',icon:Swords},
    {href:'/play',label:'Play',icon:Gamepad2},
    {href:'/algo',label:'Algo',icon:Code2},
  ]},
  {label:'Mars Shop',icon:ShoppingBag,links:[{href:'/mars-shop',label:'Mars Shop',icon:ShoppingBag}]},
  {label:'Hamjamiyat',icon:MessagesSquare,links:[{href:'/community',label:'Hamjamiyat',icon:MessagesSquare}]},
  {label:'Aloqa',icon:Mail,links:[
    {href:'/announcements',label:'E’lonlar',icon:Megaphone},
    {href:'/notifications',label:'Bildirishnomalar',icon:Bell},
  ]},
  {label:'Hisobotlar',icon:ChartNoAxesCombined,links:[{href:'/analytics',label:'Analitika',icon:ChartNoAxesCombined}]},
  {label:'Sozlamalar',icon:Settings,links:[{href:'/settings',label:'Markaz sozlamalari',icon:Settings}]},
];
