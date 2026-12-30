export const STATUSES = ['all', 'paid', 'unpaid'] as const;
export const TABS = ['orders', 'statement'] as const;
export const SORTS = ['newest', 'total'] as const;
export const ORDERS = [
  { id: '1', shop: 'Cairo Helmets', status: 'paid', total: 300 },
  { id: '2', shop: 'Cairo Brakes', status: 'unpaid', total: 900 },
  { id: '3', shop: 'Giza Helmets', status: 'unpaid', total: 100 },
  { id: '4', shop: 'Giza Chains', status: 'paid', total: 700 },
];
/** Stands in for the API: the search, the filter and the sort are its work, not the screen's. */
export function ask(q: string, status: string, sort: string) {
  const found = ORDERS.filter((o) => o.shop.toLowerCase().includes(q.toLowerCase()) && (status === 'all' || o.status === status));
  return sort === 'total' ? found.toSorted((a, b) => b.total - a.total) : found;
}
