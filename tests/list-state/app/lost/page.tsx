'use client';
// Broken on purpose: the same list, holding its search, filter and sort in component state. Every guard must fail on it.
import Link from 'next/link';
import { useState } from 'react';
import { ask, STATUSES } from '@/orders';

export default function Lost() {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortBy] = useState('newest');
  return (
    <main>
      <input aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      {STATUSES.map((s) => (
        <button key={s} type="button" onClick={() => setStatusFilter(s)}>
          {s}
        </button>
      ))}
      <ul>
        {ask(search, statusFilter, sortBy).map((o) => (
          <li key={o.id} data-testid="row">
            <Link href={`/orders/${o.id}`}>{o.shop}</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
