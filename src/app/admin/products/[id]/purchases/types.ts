export const purchaseStatuses = {
  active: 'Đang sử dụng',
  unused: 'Chưa sử dụng',
  expired: 'Đã hết hạn',
  stopped: 'Đã ngưng',
};

export interface Purchase {
  id: string;
  name: string;
  source: string;
  amount: number;
  purchasedOn: string;
  expiresOn: string;
  status: string;
  note: string;
}
