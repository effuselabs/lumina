import { priceRange, priceWith } from '@/lib/booking/visit-price';

const cut = {
  price: 65,
  staff: [
    { id: 'ana', displayName: 'Ana', price: 65 },
    { id: 'ben', displayName: 'Ben', price: 82.5 },
  ],
};
const colour = {
  price: 100,
  staff: [{ id: 'ben', displayName: 'Ben', price: 100 }],
};

it('adds up what one stylist charges for the whole visit', () => {
  expect(priceWith([cut, colour], 'ben')).toBe(182.5);
  expect(priceWith([cut], 'ana')).toBe(65);
});

it('says "From" only where it depends on who does it', () => {
  expect(priceRange([82.5, 65], 'CAD')).toBe('From $65');
  expect(priceRange([65, 65], 'CAD')).toBe('$65');
  expect(priceRange([82.5], 'CAD')).toBe('$82.50');
});
