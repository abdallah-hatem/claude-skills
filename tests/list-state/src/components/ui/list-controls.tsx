'use client';
import { type AddressField, useSearchDraft } from '@/lib/address-state';

export function SearchBox({ field, label }: { field: AddressField; label: string }) {
  const [draft, setDraft] = useSearchDraft(field);
  return <input aria-label={label} placeholder={label} value={draft} onChange={(e) => setDraft(e.target.value)} />;
}

export function Choices<T extends string>({ field, options }: { field: AddressField<T>; options: readonly T[] }) {
  return options.map((o) => (
    <button key={o} type="button" aria-pressed={field.value === o} onClick={() => field.set(o)}>
      {o}
    </button>
  ));
}
