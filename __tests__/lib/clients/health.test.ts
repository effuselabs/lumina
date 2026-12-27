import { healthLines, seesHealth } from '@/lib/clients/health';

/** Who is shown allergies and health, and what they read (#283). */

it.each([
  ['OWNER', false, true],
  ['MANAGER', false, true],
  ['STAFF', true, true],
  ['STAFF', false, false],
  // A role added later sees nothing until someone decides it should.
  ['RECEPTION', false, false],
])('%s, theirs: %s, sees it: %s', (role, theirs, sees) => {
  expect(seesHealth(role, theirs)).toBe(sees);
});

it('says what the card and the visit both say once', () => {
  expect(healthLines('Allergic to PPD', ' Allergic to PPD ')).toBe(
    'Allergic to PPD'
  );
  expect(healthLines('Allergic to PPD', 'Pregnant')).toBe(
    'Allergic to PPD\nPregnant'
  );
  expect(healthLines(null, ' ', undefined)).toBeNull();
});
