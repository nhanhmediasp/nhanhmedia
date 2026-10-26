CREATE TABLE "bot_message_templates" (
  "id" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "event" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "bot_message_templates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "bot_message_templates_channel_check" CHECK ("channel" IN ('zalo', 'telegram')),
  CONSTRAINT "bot_message_templates_event_check" CHECK ("event" IN (
    'order_created', 'payment_received', 'payment_unmatched', 'order_expiring',
    'order_expired', 'project_created', 'project_due', 'project_overdue'
  ))
);
CREATE UNIQUE INDEX "bot_message_templates_channel_event_key" ON "bot_message_templates"("channel", "event");
