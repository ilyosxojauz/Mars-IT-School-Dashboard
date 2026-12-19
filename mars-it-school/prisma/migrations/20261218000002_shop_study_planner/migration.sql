INSERT INTO "RewardProduct" (id,name,description,price,tone,category,stock,"imageUrl","deliveryUrl") VALUES
('orbit-study-planner','Orbita haftalik rejasi','Haftalik mashg‘ulotlar va takrorlash uchun yuklab olinadigan reja.',10,'','DIGITAL',100,
 '/student/astronaut.webp','/api/student/shop/study-planner')
ON CONFLICT (id) DO NOTHING;
