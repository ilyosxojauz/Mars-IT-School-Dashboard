import {
  Bell, BookOpen, CalendarDays, Code2, Coins, CreditCard, FileText, FolderOpen, Gamepad2,
  House, Keyboard, Mail, Play, Rocket, Sparkles, Store, Swords, Trophy, UserRound, Zap,
} from 'lucide-react';

export const studentRoutes = {
  dashboard: { label: 'Asosiy', icon: House },
  courses: { label: 'Kurslarim', icon: BookOpen },
  games: { label: 'O‘yin-kulgi', icon: Gamepad2 },
  'games/battle': { label: 'Battle', icon: Swords },
  'games/typing-arena': { label: 'Typing Arena', icon: Keyboard },
  'games/play': { label: 'Play', icon: Play },
  algo: { label: 'Algo', icon: Code2 },
  blog: { label: 'Blog', icon: FileText },
  hackathon: { label: 'Xakaton', icon: Rocket },
  events: { label: 'Tadbirlar va to‘garaklar', icon: CalendarDays },
  ranking: { label: 'Reyting', icon: Trophy },
  shop: { label: 'Mars Shop', icon: Store },
  payments: { label: 'Onlayn to‘lov', icon: CreditCard },
  work: { label: 'Mening ishlarim', icon: FolderOpen },
  assistant: { label: 'AI Assistant', icon: Sparkles },
  mail: { label: 'Pochta', icon: Mail },
  notices: { label: 'Bildirishnomalar', icon: Bell },
  notifications: { label: 'Bildirishnomalar', icon: Bell },
  profile: { label: 'Profil', icon: UserRound },
  attendance: { label: 'Davomat', icon: CalendarDays },
  coins: { label: 'Coin tarixi', icon: Coins },
  level: { label: 'XP va daraja', icon: Zap },
} as const;

export type StudentRoute = keyof typeof studentRoutes;

export const studentNav = [
  'dashboard', 'courses', 'games', 'algo', 'blog', 'hackathon', 'events', 'ranking',
  'shop', 'payments', 'work', 'assistant', 'mail',
] as const satisfies readonly StudentRoute[];

export const gameNav = ['games/battle', 'games/typing-arena', 'games/play'] as const;
export const studentHref = (route: StudentRoute) => `/student/${route}`;
export const isStudentRoute = (route: string): route is StudentRoute => Object.hasOwn(studentRoutes, route);
