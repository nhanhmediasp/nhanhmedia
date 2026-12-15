'use server';

import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/db';
import { purchaseStatuses } from './types';

function parseDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? date : null;
}

export async function savePurchase(productId: string, id: string, form: FormData) {
  if ((await headers()).get('x-user-role') !== 'admin') return 'Bạn cần quyền quản trị.';
  if (typeof id !== 'string' || !/^[a-f0-9-]{36}$/i.test(id)) return 'Mã khoản mua không hợp lệ.';
  const field = (key: string) => String(form.get(key) ?? '').trim();
  const name = field('name');
  const source = field('source');
  const amount = Number(field('amount'));
  const note = field('note');
  const status = field('status');
  const purchasedOn = parseDay(field('purchasedOn'));
  const expiresOn = parseDay(field('expiresOn'));

  if (!name || name.length > 200 || source.length > 500 || note.length > 4000) return 'Kiểm tra lại tên, nguồn mua và ghi chú.';
  if (!Number.isSafeInteger(amount) || amount <= 0) return 'Nhập số tiền nguyên dương theo đồng.';
  if (!purchasedOn || (field('expiresOn') && (!expiresOn || expiresOn < purchasedOn))) return 'Kiểm tra lại ngày mua và ngày hết hạn.';
  if (!Object.hasOwn(purchaseStatuses, status)) return 'Trạng thái không hợp lệ.';

  const data = { name, source, amount, note, status, purchasedOn, expiresOn };
  await prisma.resourcePurchase.upsert({
    where: { id, productId },
    create: { id, productId, ...data },
    update: data,
  });
  revalidatePath(`/admin/products/${productId}/purchases`);
  return null;
}
