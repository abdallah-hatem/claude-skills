// The type is the guard: each line under @ts-expect-error has to be refused, or `tsc` fails on the unused comment.
import { useState } from 'react';
import { Choices, SearchBox } from '@/components/ui/list-controls';
import { type AddressField, useAddressState } from '@/lib/address-state';

export function Refused() {
  const [value, set] = useState('');
  const [stock, setStock] = useState<'in' | 'out'>('in');
  // @ts-expect-error a useState value on its own
  const a = <SearchBox label="a" field={value} />;
  // @ts-expect-error the same, dressed up as a field
  const b = <SearchBox label="b" field={{ key: 'q', value, set, narrows: false }} />;
  // @ts-expect-error a filter
  const c = <Choices options={['in', 'out']} field={{ key: 'stock', value: stock, set: setStock, narrows: true }} />;
  // @ts-expect-error a field written out by hand
  const d: AddressField = { key: 'q', value, set, narrows: false };
  const address = useAddressState();
  // @ts-expect-error opening on something it does not offer
  const e = address.oneOf('stock', ['in', 'out'], 'gone');
  return [a, b, c, d.value, e.value];
}
