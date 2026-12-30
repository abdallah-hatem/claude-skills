'use client';
import Link from 'next/link';
import { Suspense } from 'react';
import { Choices, SearchBox } from '@/components/ui/list-controls';
import { useAddressState } from '@/lib/address-state';
import { ask, SORTS, STATUSES, TABS } from '@/orders';

function Kept() {
  const address = useAddressState();
  const search = address.text('q');
  const status = address.oneOf('status', STATUSES, 'all');
  const sort = address.oneOf('sort', SORTS, 'newest');
  const tab = address.oneOf('tab', TABS, 'orders');
  const narrowed = [search, status, sort].filter((f) => f.narrows).length;
  return (
    <main>
      <Choices field={tab} options={TABS} />
      <SearchBox field={search} label="Search" />
      <Choices field={status} options={STATUSES} />
      <Choices field={sort} options={SORTS} />
      {/* Two controls changed by one press. */}
      <button
        type="button"
        data-testid="both"
        onClick={() => {
          status.set('unpaid');
          sort.set('total');
        }}
      >
        {status.value}
      </button>
      <button type="button" data-testid="clear" onClick={() => address.clear(search, status, sort)}>
        {narrowed}
      </button>
      <ul>
        {ask(search.value, status.value, sort.value).map((o) => (
          <li key={o.id} data-testid="row">
            <Link href={`/orders/${o.id}`}>{o.shop}</Link>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Kept />
    </Suspense>
  );
}
