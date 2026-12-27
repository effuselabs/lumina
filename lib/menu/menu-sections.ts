/**
 * How the menu (#164) groups its services, like the price list at the desk.
 * Pure, for tests.
 */

interface Grouped {
  category: string | null;
  isActive: boolean;
  name: string;
}

export interface MenuSection<Service> {
  title: string;
  /** Taken off the menu: kept for the visits that name them. */
  off: boolean;
  services: Service[];
}

/**
 * Categories A to Z, then anything without one, then everything taken off
 * the menu, kept apart at the end. Services A to Z inside each.
 */
export function menuSections<Service extends Grouped>(
  services: Service[]
): MenuSection<Service>[] {
  const byName = (a: Service, b: Service) => a.name.localeCompare(b.name);
  const on = services.filter(service => service.isActive);
  const titles = [
    ...new Set(
      on.flatMap(service => (service.category ? [service.category] : []))
    ),
  ].sort((a, b) => a.localeCompare(b));

  return [
    ...titles.map(title => ({
      title,
      off: false,
      services: on.filter(service => service.category === title).sort(byName),
    })),
    {
      title: titles.length ? 'Other' : 'Services',
      off: false,
      services: on.filter(service => !service.category).sort(byName),
    },
    {
      title: 'Not offered now',
      off: true,
      services: services.filter(service => !service.isActive).sort(byName),
    },
  ].filter(section => section.services.length > 0);
}

/**
 * Who a new service starts with (#194): every stylist who takes online
 * bookings, so it can be booked at once; for a salon of one, the owner.
 */
export function newServiceStylists(
  stylists: { id: string; online: boolean }[]
): string[] {
  return stylists.filter(stylist => stylist.online).map(stylist => stylist.id);
}
