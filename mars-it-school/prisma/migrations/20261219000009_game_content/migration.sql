CREATE TABLE "GameContent" (
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "GameContent_pkey" PRIMARY KEY ("kind", "key"),
    CONSTRAINT "GameContent_kind_check" CHECK ("kind" IN ('typing', 'battle', 'algo'))
);
