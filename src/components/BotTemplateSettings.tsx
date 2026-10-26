'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Card, CardContent, CardHeader, CardTitle, showToast } from '@/components/ui';
import { BOT_CHANNELS, BOT_EVENTS, BOT_VARIABLES, renderBotTemplate, sampleBotData, splitBotText, validateBotTemplate,
  type BotChannel, type BotEvent, type BotTemplate } from '@/lib/bot-template-catalog';

interface TemplateRow extends BotTemplate { updatedAt: string | null }
interface TemplateState {
  templates: TemplateRow[];
  connections: Record<BotChannel, { ready: boolean; enabled: boolean }>;
}
const channelNames: Record<BotChannel, string> = { zalo: 'Zalo', telegram: 'Telegram' };
const templateKey = (channel: BotChannel, event: BotEvent) => `${channel}/${event}`;

async function fetchTemplates(): Promise<TemplateState> {
  const response = await fetch('/api/settings/bot-templates', { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Không tải được mẫu tin Bot.');
  return data;
}

export default function BotTemplateSettings({ onConfigure, active }: { onConfigure: (channel: BotChannel) => void; active: boolean }) {
  const [data, setData] = useState<TemplateState | null>(null);
  const [channel, setChannel] = useState<BotChannel>('zalo');
  const [event, setEvent] = useState<BotEvent>('order_created');
  const [drafts, setDrafts] = useState<Record<string, BotTemplate>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const editor = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    fetchTemplates().then((value) => { if (!cancelled) { setData(value); setError(''); } })
      .catch((e: Error) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [active]);

  const key = templateKey(channel, event);
  const definition = BOT_EVENTS[event];
  const saved = data?.templates.find((row) => row.channel === channel && row.event === event);
  const current = drafts[key] ?? saved ?? { channel, event, body: definition.body, enabled: true };
  const dirty = !!saved && (current.body !== saved.body || current.enabled !== saved.enabled);
  const unsavedCount = Object.values(drafts).filter((draft) => {
    const original = data?.templates.find((row) => row.channel === draft.channel && row.event === draft.event);
    return original && (draft.body !== original.body || draft.enabled !== original.enabled);
  }).length;
  const validation = validateBotTemplate(event, current.body);
  let preview = '';
  let previewError = validation;
  if (!validation) {
    try { preview = renderBotTemplate(event, current.body, sampleBotData(event)); }
    catch (e) { previewError = e instanceof Error ? e.message : 'Không thể xem trước mẫu này.'; }
  }
  const connection = data?.connections[channel];

  function edit(change: Partial<Pick<BotTemplate, 'body' | 'enabled'>>) {
    setDrafts((items) => ({ ...items, [key]: { ...current, ...change } }));
    setError('');
  }

  function insertVariable(name: string) {
    const input = editor.current;
    if (!input) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const variable = `{{${name}}}`;
    const body = current.body.slice(0, start) + variable + current.body.slice(end);
    if (body.length > 4000) { setError('Mẫu tin đã chạm giới hạn 4.000 ký tự.'); return; }
    edit({ body });
    requestAnimationFrame(() => { input.focus(); input.setSelectionRange(start + variable.length, start + variable.length); });
  }

  async function submit(test: boolean) {
    const submitted = { ...current };
    const submittedKey = key;
    setBusy(test ? 'test' : 'save'); setError('');
    try {
      const response = await fetch('/api/settings/bot-templates', {
        method: test ? 'POST' : 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(submitted),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Không xử lý được mẫu tin.');
      if (!test) {
        setData((value) => value ? { ...value, templates: value.templates.map((row) =>
          templateKey(row.channel, row.event) === submittedKey ? result.template : row) } : value);
        setDrafts((items) => { const remaining = { ...items }; delete remaining[submittedKey]; return remaining; });
      }
      showToast(test ? result.message : `Đã lưu mẫu ${BOT_EVENTS[submitted.event].label} cho ${channelNames[submitted.channel]}.`, 'success');
    } catch (e) { setError(e instanceof Error ? e.message : 'Không xử lý được mẫu tin.'); }
    finally { setBusy(''); }
  }

  if (!data) return <Card><CardContent className="space-y-3 p-6">
    <p role={error ? 'alert' : 'status'} className="text-sm">{error || 'Đang tải mẫu tin Bot…'}</p>
    {error && <Button variant="outline" onClick={() => { setError(''); fetchTemplates().then(setData).catch((e: Error) => setError(e.message)); }}>Thử tải lại</Button>}
  </CardContent></Card>;

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex gap-1 rounded-xl border border-border p-1" aria-label="Kênh thông báo">
        {BOT_CHANNELS.map((item) => <button key={item} type="button" aria-pressed={channel === item} disabled={!!busy}
          onClick={() => { setChannel(item); setError(''); }}
          className={`rounded-lg px-5 py-2 text-sm font-semibold cursor-pointer ${channel === item ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted/50'}`}>
          {channelNames[item]}
        </button>)}
      </div>
      <p className="text-sm text-muted-foreground" role="status">{unsavedCount ? `${unsavedCount} mẫu chưa lưu` : 'Các mẫu đã được lưu'}</p>
    </div>
    <p className="text-sm text-muted-foreground">Chỉnh nội dung riêng cho từng kênh. Mẫu dùng văn bản thường; tin dài được chia tự động. Thay đổi chỉ áp dụng sau khi lưu.</p>
    {error && <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">{error}</p>}
    <label className="block space-y-2 text-sm font-semibold lg:hidden">Loại thông báo
      <select aria-label="Loại thông báo" value={event} disabled={!!busy} onChange={(e) => { setEvent(e.target.value as BotEvent); setError(''); }}
        className="mt-2 block w-full rounded-xl border border-border bg-card px-3 py-3 text-base font-normal">
        {(Object.keys(BOT_EVENTS) as BotEvent[]).map((item) => <option key={item} value={item}>{BOT_EVENTS[item].label}</option>)}
      </select>
    </label>
    <div className="grid gap-5 lg:grid-cols-[230px_minmax(0,1fr)]">
      <nav className="hidden self-start rounded-xl border border-border bg-card p-2 lg:block" aria-label="Loại thông báo Bot">
        {(Object.keys(BOT_EVENTS) as BotEvent[]).map((item) => {
          const row = drafts[templateKey(channel, item)] ?? data.templates.find((entry) => entry.channel === channel && entry.event === item);
          return <button key={item} type="button" aria-pressed={event === item} disabled={!!busy}
            onClick={() => { setEvent(item); setError(''); }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-3 text-left text-sm cursor-pointer ${event === item ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground hover:bg-muted/50'}`}>
            <span>{BOT_EVENTS[item].label}</span><span className="shrink-0 text-xs">{row?.enabled === false ? 'Tắt' : 'Bật'}</span>
          </button>;
        })}
      </nav>
      <div className="min-w-0 space-y-4">
        {!connection?.ready || (channel === 'zalo' && !connection.enabled) ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-muted/30 p-4 text-sm">
          <p>{!connection?.ready ? `${channelNames[channel]} chưa có đủ cấu hình bot và người nhận tin.` : 'Thông báo tự động Zalo đang tắt. Bạn vẫn có thể gửi thử.'}</p>
          <Button variant="outline" size="sm" onClick={() => onConfigure(channel)}>Mở cấu hình {channelNames[channel]}</Button>
        </div> : null}
        <Card>
          <CardHeader><div className="flex flex-wrap items-center justify-between gap-3">
            <CardTitle>{definition.label} · {channelNames[channel]}</CardTitle>
            <label className="flex cursor-pointer items-center gap-2 text-sm"><input type="checkbox" checked={current.enabled} disabled={!!busy}
              onChange={(e) => edit({ enabled: e.target.checked })} className="h-4 w-4 accent-primary" />Bật mẫu thông báo</label>
          </div></CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-5 xl:grid-cols-2">
              <div className="min-w-0 space-y-3">
                <label htmlFor="bot-template-body" className="text-sm font-semibold">Nội dung tin nhắn</label>
                <textarea id="bot-template-body" ref={editor} value={current.body} maxLength={4000} disabled={!!busy} spellCheck={false}
                  onChange={(e) => edit({ body: e.target.value })} rows={14} aria-describedby="bot-template-validation"
                  className="w-full rounded-xl border border-border bg-input p-4 font-mono text-sm leading-relaxed focus:outline-none focus:ring-2 focus:ring-ring" />
                <p className="text-xs text-muted-foreground">{current.body.length.toLocaleString('vi-VN')} / 4.000 ký tự trong mẫu</p>
                <p id="bot-template-validation" role={previewError ? 'alert' : undefined} className={`text-sm ${previewError ? 'text-red-600' : 'text-muted-foreground'}`}>
                  {previewError || 'Chọn biến bên dưới để chèn tại vị trí con trỏ.'}
                </p>
              </div>
              <div className="min-w-0 space-y-3">
                <h3 className="text-sm font-semibold">Xem trước</h3>
                <p className="text-xs text-muted-foreground">Dữ liệu minh họa; thông báo thực tế lấy thông tin từ đơn hàng hoặc dự án.</p>
                <pre className="min-h-56 whitespace-pre-wrap break-words rounded-xl border border-border bg-muted/30 p-4 text-sm leading-relaxed [overflow-wrap:anywhere] font-sans">{previewError ? 'Sửa lỗi trong mẫu để xem trước.' : preview}</pre>
                {preview && <p className="text-xs text-muted-foreground">{preview.length.toLocaleString('vi-VN')} ký tự sau khi điền dữ liệu minh họa · {splitBotText(preview, channel === 'zalo' ? 2000 : 4096).length} tin nhắn</p>}
              </div>
            </div>
            <div className="space-y-2 border-t border-border pt-4">
              <h3 className="text-sm font-semibold">Biến dùng cho {definition.label.toLowerCase()}</h3>
              <div className="flex flex-wrap gap-2">
                {definition.variables.map((name) => <button key={name} type="button" disabled={!!busy} title={BOT_VARIABLES[name].label}
                  onClick={() => insertVariable(name)} aria-label={`Chèn ${BOT_VARIABLES[name].label}`}
                  className="cursor-pointer rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary">
                  {`{{${name}}}`}
                </button>)}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-t border-border pt-4">
              <Button disabled={!!busy || !!previewError || !dirty} loading={busy === 'save'} onClick={() => submit(false)}>Lưu mẫu</Button>
              <Button variant="outline" disabled={!!busy || !!previewError || !connection?.ready} loading={busy === 'test'} onClick={() => submit(true)}>Gửi thử qua {channelNames[channel]}</Button>
              <Button variant="outline" disabled={!!busy} onClick={() => edit({ body: definition.body, enabled: true })}>Khôi phục mặc định</Button>
            </div>
            <p className="text-xs text-muted-foreground">Gửi thử dùng bản đang sửa và không tự lưu. Khôi phục mặc định cũng cần bấm Lưu mẫu để áp dụng.</p>
          </CardContent>
        </Card>
      </div>
    </div>
  </div>;
}
