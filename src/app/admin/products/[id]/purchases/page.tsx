import Link from 'next/link';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { prisma } from '@/lib/db';
import { PurchaseLedger } from './purchase-ledger';

export default async function PurchasesPage({ params }: { params: Promise<{ id: string }> }) {
  if ((await headers()).get('x-user-role') !== 'admin') notFound();
  const { id } = await params;
  const product = await prisma.product.findUnique({
    where: { id },
    select: {
      name: true,
      resourcePurchases: { orderBy: [{ purchasedOn: 'desc' }, { id: 'desc' }] },
    },
  });
  if (!product) notFound();
  const rows = product.resourcePurchases.map(row => ({
    ...row,
    purchasedOn: row.purchasedOn.toISOString().slice(0, 10),
    expiresOn: row.expiresOn?.toISOString().slice(0, 10) ?? '',
  }));

  return <div className="space-y-5">
    <Link href="/admin/products" className="text-sm text-muted-foreground hover:underline">← Sản phẩm</Link>
    <header><h1 className="text-2xl font-bold">Chi phí tài nguyên</h1>
      <p className="mt-1 text-muted-foreground">{product.name}</p></header>
    <PurchaseLedger key={id} productId={id} rows={rows} />
  </div>;
}
