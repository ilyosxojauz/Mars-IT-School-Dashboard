# MARS IT School CRM

Next.js App Router, TypeScript, Tailwind CSS, Prisma va PostgreSQL asosidagi mahalliy CRM.

## Ishga tushirish

Windows’da mavjud `.postgres` katalogi va `.env` bilan `npm run dev` PostgreSQL’ni `127.0.0.1:55432` manzilida ishga tushiradi va bazaga ulanish tayyor bo‘lgach Next.js’ni ochadi. Kompyuter qayta yoqilgandan keyin ham shu buyruqni bajaring. CRM manzili — http://127.0.0.1:3000/login.

Yangi muhitni sozlash uchun:

1. Node.js 22.12+ va PostgreSQL o‘rnating.
2. `.env.example` faylini `.env` nomi bilan ko‘chiring va mavjud PostgreSQL bazangiz uchun `DATABASE_URL` yozing.
3. `npm ci` va `npm run db:setup` ni bajaring. Bu buyruq Prisma Client yaratadi, migratsiyani qo‘llaydi va bo‘sh bazaga demo yozuvlarini qo‘shadi.
4. `npm run dev` ni bajaring va http://127.0.0.1:3000 manzilini oching.

`npm run typecheck`, `npm run lint` va `npm run build` loyihani tekshiradi. Server ishlayotganida `npm test` o‘nta admin sahifasi, rollar, sozlamalar va PostgreSQL CRUD amallarini tekshiradi. Boshqa port uchun `CRM_TEST_URL` qiymatini belgilang. Testlarni demo bazada bajaring.

Agar development muhiti Next.js CLI jarayoniga yordamchi jarayon ochishga ruxsat bermasa, `MARS_DEV_IN_PROCESS=1` bilan `npm run dev` Turbopack va Fast Refresh’ni asosiy Node.js jarayonida ishga tushiradi.

Pul qiymatlari butun tiyin sifatida PostgreSQL `DECIMAL` ustunlarida saqlanadi. Qarzdorlikni hisoblashda tasdiqlangan to‘lovlar ayriladi. O‘quvchini guruhdan chiqarish davomat va to‘lov tarixini saqlaydi.

Demo serveri faqat loopback interfeysida ishlaydi. Kirish /login sahifasi orqali amalga oshiriladi.

## Lokal akkauntlar

Lokal HTTP uchun .env fayliga AUTH_LOCAL_HTTP=1 qiymatini qo‘shing. npm run db:demo-accounts buyrug‘i mavjud demo o‘quvchilariga ikkita akkaunt bog‘laydi va bitta demo administrator yaratadi. Parollar repozitoriyga kiritilmaydigan .env.demo fayliga yoziladi. npm test shu fayldan foydalanadi.

Sessiya cookie fayli odatiy sozlamalarda Secure, HttpOnly va SameSite=Strict atributlariga ega. AUTH_LOCAL_HTTP=1 lokal loopback demo uchun HTTP rejimini yoqadi. HTTPS bilan AUTH_LOCAL_HTTP qiymatini olib tashlang va kerak bo‘lsa AUTH_ORIGIN qiymatiga saytning to‘liq origin manzilini yozing.

PostgreSQL akkaunt migratsiyasi pgcrypto kengaytmasidan foydalanadi.

Administrator Ustozlar bo‘limida ustoz akkauntini yaratadi yoki parolini tiklaydi. Ustoz o‘z guruhlari va davomatini boshqaradi. Sozlamalarda markazning nomi, o‘quvchilar kabinetida ko‘rsatiladigan aloqa ma’lumotlari va administrator paroli tahrirlanadi.

## Algo

Student kabinetida `/student/algo` yo‘nalishini oching. Windows lokal dev ishga tushirgichi runner’ni `127.0.0.1:3017` da alohida jarayon sifatida ishga tushiradi. Alohida sozlangan muhitda Node.js 26 bilan `npm run algo:runner` ni ishga tushiring, kamida 40 belgili `ALGO_RUNNER_TOKEN` ni CRM va runner’ga bering va CRM’da `ALGO_RUNNER_URL` ni belgilang. Runner loopback’ga bog‘langan. Alohida mashinadan foydalanilganda autentifikatsiyalangan HTTPS proksi orqali ulaning.

CRM’dan alohida runner har ish uchun yangi V8 worker ochadi. U faqat o‘quv sintaksisini interpretatsiya qiladi, muhit o‘zgaruvchilari uzatilmaydi, bajarish muddati 1,8 soniya, worker V8 old-space limiti 32 MiB. `Run` ochiq misollarni tekshiradi. `Submit` barcha testlarni tekshiradi va natijani PostgreSQL’ga yozadi.
