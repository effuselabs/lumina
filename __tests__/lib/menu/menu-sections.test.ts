import { menuSections, newServiceStylists } from '@/lib/menu/menu-sections';

const service = (name: string, category: string | null, isActive = true) => ({
  name,
  category,
  isActive,
});

describe('menuSections', () => {
  it('lists categories A to Z, the uncategorised next, and what’s off last', () => {
    const sections = menuSections([
      service('Manicure', 'Nails'),
      service('Old perm', 'Hair', false),
      service('Trim', 'Hair'),
      service('Consultation', null),
      service('Cut', 'Hair'),
    ]);
    expect(
      sections.map(section => [
        section.title,
        section.off,
        section.services.map(each => each.name),
      ])
    ).toEqual([
      ['Hair', false, ['Cut', 'Trim']],
      ['Nails', false, ['Manicure']],
      ['Other', false, ['Consultation']],
      ['Not offered now', true, ['Old perm']],
    ]);
  });

  it('calls a menu with no categories just services', () => {
    expect(
      menuSections([service('Cut', null)]).map(section => section.title)
    ).toEqual(['Services']);
  });

  it('leaves out a category whose services are all off', () => {
    expect(
      menuSections([service('Old perm', 'Perms', false)]).map(
        section => section.title
      )
    ).toEqual(['Not offered now']);
  });
});

describe('newServiceStylists', () => {
  it('starts a new service with everyone who takes online bookings (#194)', () => {
    expect(
      newServiceStylists([
        { id: 'sarah', online: true },
        { id: 'desk-only', online: false },
        { id: 'mike', online: true },
      ])
    ).toEqual(['sarah', 'mike']);
  });
});
