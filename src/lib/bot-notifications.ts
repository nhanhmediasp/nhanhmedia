import { notifyTelegramAdmin } from '@/lib/telegram';
import { notifyZaloAdmin } from '@/lib/zalo';
import { after } from 'next/server';

/** Await both channels so serverless runtimes do not drop work after the response. */
export async function notifyAdminBots(html: string): Promise<void> {
  await Promise.allSettled([notifyTelegramAdmin(html), notifyZaloAdmin(html)]);
}

/** Keep order creation and cron responses fast while retaining serverless lifetime. */
export function scheduleAdminBotNotification(html: string): void {
  after(() => notifyAdminBots(html));
}
