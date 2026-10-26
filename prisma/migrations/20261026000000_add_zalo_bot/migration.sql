ALTER TABLE "website_settings"
  ADD COLUMN "zalo_bot_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "zalo_bot_token" TEXT,
  ADD COLUMN "zalo_webhook_secret" TEXT,
  ADD COLUMN "zalo_admin_chat_id" TEXT,
  ADD COLUMN "zalo_admin_name" TEXT,
  ADD COLUMN "zalo_link_code_hash" TEXT,
  ADD COLUMN "zalo_link_expires_at" TIMESTAMP(3);
