import { nameOnFile, visitName } from '@/lib/services/visit-name';

const ana = { firstName: 'Mary Ann', lastName: 'Ruiz' };

it('is the name given at booking, whoever’s record the phone found', () => {
  const visit = { clientName: 'Ben Ruiz Diaz', client: ana };
  expect(visitName(visit)).toEqual({
    firstName: 'Ben',
    lastName: 'Ruiz Diaz',
    full: 'Ben Ruiz Diaz',
  });
  expect(nameOnFile(visit)).toBe('Mary Ann Ruiz');
});

it('splits a name the way the record does, when they are the same', () => {
  const visit = { clientName: 'Mary Ann Ruiz', client: ana };
  expect(visitName(visit)).toMatchObject(ana);
  expect(nameOnFile(visit)).toBeNull();
});

it('falls back to the record, then to a walk-in', () => {
  expect(visitName({ clientName: null, client: ana }).full).toBe(
    'Mary Ann Ruiz'
  );
  expect(nameOnFile({ clientName: ' ', client: ana })).toBeNull();
  expect(visitName({ clientName: null, client: null })).toEqual({
    firstName: 'Walk-in',
    lastName: '',
    full: 'Walk-in',
  });
});

it('takes one word as a first name', () => {
  expect(visitName({ clientName: 'Ana', client: null })).toEqual({
    firstName: 'Ana',
    lastName: '',
    full: 'Ana',
  });
  expect(
    nameOnFile({
      clientName: 'Ana',
      client: { firstName: 'Ana', lastName: '' },
    })
  ).toBeNull();
});
