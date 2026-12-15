CREATE TABLE "resource_purchases" (
    "id" TEXT PRIMARY KEY,
    "product_id" TEXT NOT NULL REFERENCES "products"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "name" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL CHECK ("amount" > 0),
    "source" TEXT NOT NULL,
    "purchased_on" DATE NOT NULL,
    "expires_on" DATE CHECK ("expires_on" >= "purchased_on"),
    "status" TEXT NOT NULL,
    "note" TEXT NOT NULL
);

CREATE INDEX "resource_purchases_product_id_purchased_on_idx"
    ON "resource_purchases"("product_id", "purchased_on");
