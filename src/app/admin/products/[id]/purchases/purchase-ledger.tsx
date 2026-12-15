'use client';

import { useState, type FormEvent } from 'react';
import { Button, Card, CardContent, showToast } from '@/components/ui';
import { savePurchase } from './actions';
import { purchaseStatuses, type Purchase } from './types';

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const displayDay = (date: string) => date.split('-').reverse().join('/');
const inputClass = 'mt-1 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm';

export function PurchaseLedger({ productId, rows }: { productId: string; rows: Purchase[] }) {
  const [draft, setDraft] = useState<Purchase | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  function open(row?: Purchase) {
    setError('');
    setDraft(row ?? {
      id: crypto.randomUUID(), name: '', source: '', amount: 0, status: 'active', note: '',
      purchasedOn: new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()),
      expiresOn: '',
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || saving) return;
    const data = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      const message = await savePurchase(productId, draft.id, data);
      if (message) setError(message);
      else {
        setDraft(null);
        showToast('Đã lưu khoản mua tài nguyên.');
      }
    } catch {
      setError('Chưa xác nhận được lần lưu. Bạn có thể thử lưu lại.');
    } finally {
      setSaving(false);
    }
  }

  return <Card><CardContent>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-sm text-muted-foreground">Tổng chi phí tài nguyên</p>
        <strong className="text-2xl tabular-nums">{money.format(rows.reduce((sum, row) => sum + row.amount, 0))}</strong></div>
      {!draft && <Button onClick={() => open()}>Thêm khoản mua</Button>}
    </div>
    {draft && <form key={draft.id} onSubmit={submit} className="my-5 space-y-4 border-y border-border py-5">
      <h2 className="font-semibold">{rows.some(row => row.id === draft.id) ? 'Sửa khoản mua' : 'Thêm khoản mua'}</h2>
      <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2 text-sm">
        <label>Tên tài nguyên<input autoFocus required maxLength={200} name="name" placeholder="Canva Edu Admin" defaultValue={draft.name} className={inputClass}/></label>
        <label>Chi phí (đồng)<input type="number" required min="1" step="1" name="amount" placeholder="100000" defaultValue={draft.amount || ''} className={inputClass}/></label>
        <label>Nguồn mua<input name="source" maxLength={500} placeholder="Tên người bán, cửa hàng hoặc đường dẫn" defaultValue={draft.source} className={inputClass}/></label>
        <label>Trạng thái<select name="status" defaultValue={draft.status} className={inputClass}>{Object.entries(purchaseStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Ngày mua<input name="purchasedOn" type="date" required defaultValue={draft.purchasedOn} className={inputClass}/></label>
        <label>Ngày hết hạn (nếu có)<input name="expiresOn" type="date" defaultValue={draft.expiresOn} className={inputClass}/></label>
        <label className="sm:col-span-2">Ghi chú<textarea name="note" rows={2} maxLength={4000} defaultValue={draft.note} className={inputClass}/></label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex gap-2"><Button type="submit" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu khoản mua'}</Button>
        <Button type="button" variant="outline" disabled={saving} onClick={() => setDraft(null)}>Hủy</Button></div>
    </form>}
    {!rows.length && !draft && <p className="mt-5 border-t border-border pt-4 text-sm text-muted-foreground">Sản phẩm này chưa có khoản mua tài nguyên.</p>}
    <ul className="mt-4 divide-y divide-border">{rows.map(row => <li key={row.id} className="py-4 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-2"><strong className="break-all">{row.name}</strong>
        <strong className="tabular-nums">{money.format(row.amount)}</strong></div>
      <p className="mt-1">{purchaseStatuses[row.status as keyof typeof purchaseStatuses]} · Mua ngày {displayDay(row.purchasedOn)}{row.expiresOn && ' · Hết hạn ' + displayDay(row.expiresOn)}</p>
      {row.source && <p className="mt-1 break-words text-muted-foreground">Nguồn mua: {row.source}</p>}
      {row.note && <p className="mt-1 whitespace-pre-wrap break-words">{row.note}</p>}
      {!draft && <button type="button" aria-label={`Sửa khoản mua ${row.name}`} className="mt-2 cursor-pointer text-primary hover:underline" onClick={() => { open(row); window.scrollTo({ top: 0 }); }}>Sửa khoản mua</button>}
    </li>)}</ul>
  </CardContent></Card>;
}
