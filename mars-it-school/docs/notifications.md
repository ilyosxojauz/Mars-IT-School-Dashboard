# Mars Dashboard bildirishnomalari

Student sahifasi [/student/notifications](http://127.0.0.1:3000/student/notifications), Teacher sahifasi [/teacher/notifications](http://127.0.0.1:3000/teacher/notifications), Admin sahifasi [/notifications](http://127.0.0.1:3000/notifications). Eski `/student/notices` va uning API manzili ham shu omborni o‘qiydi. Sana va vaqtlar Asia/Tashkent zonasida ko‘rsatiladi.

## Integratsiyalar

| Modul | Hodisalar va qabul qiluvchilar |
| --- | --- |
| Blog | Post muallifiga Like va yangi izoh, izoh muallifiga javob, Student foydalanuvchilariga @username eslatmasi, muallifga post yoki izoh yashirilishi va tiklanishi. Post kamida 3 Like yig‘ib, markaz bo‘yicha Top 10 ga kirganda bir marta xabar keladi. Like olib tashlanib qayta bosilganda yuborilmaydi. |
| Kurs va dars | Kursga biriktirish, yangi modul, yangi yoki ko‘chirilgan dars, bekor qilingan dars, guruh jadvali, qo‘shimcha dars, davomat yangilanishi, moduldagi yoki kursdagi darslarni yakunlash. |
| Uyga vazifa, test, loyiha | Studentga yangi topshiriq, muddatdan bir kun oldin va muddat tugaganda eslatma, qabul yoki qaytarish, baho va izoh, Coin farqi. Teacherga yangi va qayta topshirilgan ish. Mavjud test topshiriqlari shu oqimga kiradi. |
| Coin, XP, Level, yutuqlar | Ustoz yoki vazifa Coin mukofotining o‘zgarishi, xariddan sarf va qaytarim, kunlik vazifa va uning Coin mukofoti, Streak va himoya, Level va profil medallari. Streak xavfi mahalliy 20:00 dan so‘ng, qolgan kunlik vazifalar asosida tekshiriladi. |
| Reyting | Markaz bo‘yicha XP, Coin, Battle, Typing, musobaqa va yutuqlar jadvalidagi Top 10, podium va birinchi o‘rin. Har bir pog‘ona uchun oyda bitta bildirishnoma, yuqoriroq pog‘onadan tushganda pastroq pog‘ona uchun bildirishnoma kelmaydi. Oylik Coin natijasi Top 10 ga yuboriladi. |
| Battle | Taklif, qabul, rad etish, start va yakun, g‘alaba yoki boshqa natija va server hisoblagan XP. |
| Typing | Shaxsiy rekord, bosqich, kunlik Coin mukofoti, yaqin 30 kunda o‘ynaganlar uchun kunlik start va avvalgi kunning haqiqiy ishtirokchilari uchun o‘rin hamda WPM. |
| Play | O‘yin yakuni hamda sinf viktorinasining boshlanishi, hisoblangan natijasi va yopilishi. Viktorina havolasi tegishli xonani ochadi, API a’zolikni tekshiradi. |
| Algo | Birinchi qabul qilingan yechim va server bergan XP. |
| Mars Shop | Xarid, buyurtma tasdiqlanishi, tayyorlanishi, olib ketishga tayyorligi, topshirilishi yoki bekor qilinishi, Coin qaytarimi, raqamli inventar, obuna bo‘lingan toifadagi yangi mahsulot. Admin uchun yangi buyurtma va kam qolgan mahsulot. |
| Xakaton | E’lon va boshlanish, registratsiya/start/topshirish eslatmalari, jamoaga a’zo qo‘shilishi, loyiha topshirilishi, bahosi, natija va sovrinli o‘rin, sertifikat berilishi yoki bekor qilinishi. |
| Tadbir va to‘garaklar | E’lon, tasdiqlangan registratsiya, 24 soat va 1 soat qolganda eslatma, manzil yoki vaqt o‘zgarishi, bekor qilinishi. |
| Pochta | Shaxsiy xabar va javob, Admin pochta e’loni. Suhbatning ishtirokchilari API darajasida tekshiriladi. Pochta o‘qilmagan soni bildirishnomalardan alohida. |
| To‘lovlar | Yangi hisob, 7/3/1 kun oldin va muddat o‘tganda qarzdorlik, Admin yozgan real to‘lov holati yoki o‘zgarishi. Eslatma faqat tasdiqlangan to‘lovlar qarzni qoplamagan bo‘lsa yuboriladi. |
| Mening ishlarim | Dars va topshiriqning haqiqiy natijalari shu bo‘limga bog‘langan. Shaxsiy disk 90% chegarasidan o‘tganda va to‘lganda xabar. |
| Admin va xavfsizlik | Barcha foydalanuvchilar, Studentlar, Teacherlar, filial, guruh, kurs yoki bitta akkauntga hozir yoki reja asosida e’lon. Parol o‘zgarsa majburiy bildirishnoma. |

## Ishga tushirish

- Lokal ishga tushirgich PostgreSQL, Next.js, Algo runner bilan birga notification worker’ni ishga tushiradi. Alohida jarayon sifatida `npm run notifications:worker` ham ishlaydi.
- Migratsiyalar 002–006 mavjud PostgreSQL bazasiga qo‘llandi. 17 ta eski bildirishnoma o‘qilganlik tarixi bilan import qilindi. Keyingi muhitga migratsiyadan so‘ng `node --env-file-if-exists=.env scripts/notifications-backfill.mjs` bir marta ishga tushiriladi. Mavjud kelgusi eslatmalar migratsiyada navbatga qo‘yiladi.
- Web Push uchun serverda `MARS_PUSH_PRIVATE_JWK` (P-256 private JWK) va `MARS_PUSH_SUBJECT` (HTTPS URL yoki mailto) kerak. Brauzer ruxsati va akkauntdagi Push sozlamasi yoqilganda obuna yoziladi. Push xabari umumiy bo‘ladi va sessiya bilan ochiladigan bildirishnomalar ro‘yxatiga olib boradi. Provayder orqali real yetkazish lokal sinovda tekshirilmadi.

## Yetkazish va xavfsizlik

Asosiy yozuv va `NotificationEvent` / `NotificationOutbox` bitta PostgreSQL tranzaksiyasida yaratiladi. Worker navbatni blokirovka bilan oladi, yetkazishdan oldin amaldagi afzalliklar, eslatma va tegishli auditoriyani tekshiradi. Unikal event kaliti hamda `recipientId + eventId` dublikatlarni cheklaydi. Vaqtinchalik xatolar qayta urinish bilan bajariladi, muvaffaqiyatsiz navbat yozuvlarida urinishlar soni saqlanadi. Yangi dizayn modulida server tranzaksiyasidan `lib/notifications.ts` ichidagi `emitNotification(tx, event)` chaqiriladi.

SSE PostgreSQL `LISTEN/NOTIFY` va qisqa zaxira so‘rov orqali ishlaydi. SSE kursori aloqa uzilganda o‘tkazib yuborilgan yozuvlarni qayta oladi. O‘qilgan va o‘chirilgan holatlar PostgreSQL’da saqlanib, bir nechta tabda yangilanadi. Xizmat faqat sessiyaning foydalanuvchi identifikatori bo‘yicha o‘qiydi va o‘zgartiradi. Push paketi faqat yangi bildirishnoma borligini bildiradi. Majburiy xavfsizlik e’lonlari kategoriya va DND sozlamalaridan qat’i nazar yetkaziladi.

## Hozircha alohida hodisa manbasi yo‘q

Izohga Like, shaxsiy Typing takliflari, Battle turniri jadvali va uning rasmiy natijalari, Algo kategoriyasini ochish va dasturlash turniri, Xakatondagi shaxsiy taklifni yuborish yoki rad etish, tadbir kutish ro‘yxati, pochta fayl biriktirmalari, mustaqil portfolio loyihasini Teacher tekshirishi, Teacher’ning alohida o‘quv fayli yuklash oqimi va mustaqil imtihon sessiyalari. Mavjud uyga vazifa tizimidagi testlar va Xakaton sertifikatlari ulangan. Teacher akkauntida yuboruvchi ismi va standart belgi chiqadi.

## Integratsion sinov

`tests/crm.test.mjs` ichidagi Notification SSE sinovi 2 Student, Teacher va Admin sessiyalaridan foydalanadi. U Like, izoh va javob, topshiriq, topshirish, baho, Coin, buyurtma holati, rejalangan e’lon, shaxsiy xabar, haqiqiy to‘lov yozuvi, Xakaton va tadbir eslatmalari, qayta ulanish, ruxsatsiz ID, dublikat va rollbackni tekshiradi. Ushbu sinov haqiqiy HTTP SSE oqimini ishlatadi.

`npm test` 14/14, `npm run build`, `npm run lint` va `npm run typecheck` muvaffaqiyatli. Yakuniy worker tuzatishidan keyin Notification SSE sinovi alohida qayta o‘tdi. Windows ruxsat xatosi lokal Chrome orqali desktop va mobil ko‘rinishni tekshirishga to‘sqinlik qildi.
