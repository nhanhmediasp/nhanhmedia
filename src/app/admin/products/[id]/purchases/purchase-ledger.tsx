'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { showToast } from '@/components/ui';
import { Pencil, Plus } from 'lucide-react';
import { savePurchase } from './actions';
import { purchaseStatuses, type Purchase } from './types';

const money = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const displayDay = (date: string) => date.split('-').reverse().join('/');
export function PurchaseLedger({ productId, productName, rows }: { productId: string; productName: string; rows: Purchase[] }) {
  const [draft, setDraft] = useState<Purchase | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (draft) dialog.current?.showModal();
    else dialog.current?.close();
  }, [draft]);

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

  const total = rows.reduce((sum, row) => sum + row.amount, 0);
  return <>
    <header className="purchase-heading">
      <div><p>{productName}</p><h1>Chi phí tài nguyên</h1></div>
      <button className="purchase-button" onClick={() => open()}><Plus size={16} />Thêm khoản mua</button>
    </header>
    <section className="purchase-panel" aria-label="Lịch sử mua">
      <div className="purchase-summary">
        <div><h2>Lịch sử mua</h2><p>{rows.length} khoản mua</p></div>
        <div className="purchase-total"><p>Tổng đã chi</p><strong>{money.format(total)}</strong></div>
      </div>
      {rows.length === 0 ? <p className="purchase-empty">Sản phẩm này chưa có khoản mua tài nguyên.</p> :
        <table className="purchase-table">
          <thead><tr>{['Tài nguyên', 'Nguồn mua', 'Ngày mua', 'Trạng thái', 'Chi phí', ''].map(title =>
            <th key={title} scope="col" aria-label={title || 'Thao tác'}>{title}</th>)}</tr></thead>
          <tbody>{rows.map(row => <tr key={row.id}>
            <td><strong>{row.name}</strong>{row.note && <small>Ghi chú: {row.note}</small>}</td>
            <td><span className="purchase-mobile-label">Nguồn mua: </span>{row.source || '—'}</td>
            <td><span className="purchase-mobile-label">Ngày mua: </span>{displayDay(row.purchasedOn)}
              {row.expiresOn && <small>Hết hạn {displayDay(row.expiresOn)}</small>}</td>
            <td><span className="purchase-status" data-status={row.status}>{purchaseStatuses[row.status as keyof typeof purchaseStatuses]}</span></td>
            <td><strong>{money.format(row.amount)}</strong></td>
            <td><button className="purchase-edit" title="Sửa khoản mua" aria-label={`Sửa khoản mua ${row.name}`} onClick={() => open(row)}><Pencil size={15} /></button></td>
          </tr>)}</tbody>
        </table>}
    </section>
    <dialog className="purchase-dialog" ref={dialog} aria-labelledby="purchase-form-title"
      onCancel={event => { event.preventDefault(); if (!saving) setDraft(null); }}>
      {draft && <form key={draft.id} onSubmit={submit}>
        <header><h2 id="purchase-form-title">{rows.some(row => row.id === draft.id) ? 'Sửa khoản mua' : 'Thêm khoản mua'}</h2>
          <p className="purchase-muted">{productName}</p></header>
      <fieldset disabled={saving}>
        <label>Tên tài nguyên<input autoFocus required maxLength={200} name="name" placeholder="Canva Edu Admin" defaultValue={draft.name}/></label>
        <label>Chi phí (đồng)<input type="number" required min="1" step="1" name="amount" placeholder="100000" defaultValue={draft.amount || ''}/></label>
        <label>Nguồn mua<input name="source" maxLength={500} placeholder="Tên người bán, cửa hàng hoặc đường dẫn" defaultValue={draft.source}/></label>
        <label>Trạng thái<select name="status" defaultValue={draft.status}>{Object.entries(purchaseStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label>Ngày mua<input name="purchasedOn" type="date" required defaultValue={draft.purchasedOn}/></label>
        <label>Ngày hết hạn (nếu có)<input name="expiresOn" type="date" defaultValue={draft.expiresOn}/></label>
        <label>Ghi chú<textarea name="note" rows={2} maxLength={4000} defaultValue={draft.note}/></label>
      </fieldset>
      {error && <p role="alert" className="purchase-error">{error}</p>}
        <footer>
          <button type="button" className="purchase-button secondary" disabled={saving} onClick={() => setDraft(null)}>Hủy</button>
          <button type="submit" className="purchase-button" disabled={saving}>{saving ? 'Đang lưu…' : 'Lưu khoản mua'}</button>
        </footer>
      </form>}
    </dialog>
  </>;
}
