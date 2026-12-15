import './ledger.css';
import { ArrowLeft } from 'lucide-react';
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

  return <div className="purchase-page">
    <Link href="/admin/products" className="purchase-back"><ArrowLeft size={15} /> Sản phẩm &amp; Giá</Link>
    <PurchaseLedger key={id} productId={id} productName={product.name} rows={rows} />
  </div>;
}
