import { faker } from '@faker-js/faker';
import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { DateTime } from 'luxon';
import { type BookingPresetId, brand } from '../lib/design/tokens';
import {
  DEMO_EMMA_EMAIL,
  DEMO_MIKE_EMAIL,
  DEMO_OWNER_EMAIL,
  DEMO_PASSWORD,
  DEMO_SALON_EMAIL,
  DEMO_SALON_WEBSITE,
  moveDemoAccounts,
} from './demo-accounts';
import {
  initializeSeedSystem,
  loadSeedConfig,
  verifyDataIntegrity,
} from './factories/index';

const prisma = new PrismaClient();

/**
 * The demo salon is the same salon every time it is seeded.
 *
 * Every random draw in the seed goes through faker, and faker was never
 * seeded, so each run invented different staff, services, prices and clients.
 * Screenshots of seeded pages could not be compared from one run to the next
 * (#112), and a bug seen on one database could not be reproduced on another.
 * Set SEED_FAKER to a different number for a different, equally reproducible,
 * salon.
 */
const DEMO_SEED = Number(process.env.SEED_FAKER ?? 20260601);

/** The demo salon's logo, committed under public/ (#158). */
const DEMO_SALON_LOGO = '/demo/salon-logo.svg';

/** One of the booking presets in lib/design/tokens.ts. */
const DEMO_SALON_PRESET: BookingPresetId = 'sage';

/**
 * Give each demo stylist login (mike@, emma@) a stylist of the demo salon:
 * the factories create stylists with users of their own, so without this
 * the stylist logins have no column, and My day (#161) is empty for them.
 * Takes over a generated stylist who works some days, keeping their
 * roster, services and visits; does nothing for a login already linked.
 */
async function linkDemoStylists(
  businessId: string,
  users: { id: string; name: string | null }[]
) {
  for (const user of users) {
    const linked = await prisma.staff.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (linked) continue;
    const stylist = await prisma.staff.findFirst({
      where: {
        businessId,
        isActive: true,
        staffAvailability: { some: {} },
        userId: { notIn: users.map(({ id }) => id) },
      },
      // By name, which the seeded faker makes the same every run: ids are
      // random, and Emma and Mike landing on different stylists each seed
      // changed the Staff screenshots (#164).
      orderBy: [{ displayName: 'asc' }, { id: 'asc' }],
      select: { id: true },
    });
    if (!stylist) return;
    await prisma.staff.update({
      where: { id: stylist.id },
      data: { userId: user.id, displayName: user.name ?? undefined },
    });
  }
}

async function main() {
  console.log('🌱 Starting enhanced database seed...');
  faker.seed(DEMO_SEED);

  const startTime = Date.now();

  // Load seed configuration
  const config = loadSeedConfig();
  console.log(`📋 Seed configuration loaded:`);
  console.log(`  - Clients: ${config.clients.count}`);
  console.log(`  - Staff: ${config.staff.count}`);
  console.log(`  - Historical months: ${config.appointments.historicalMonths}`);
  console.log(`  - Service categories: ${config.services.categories.length}`);
  console.log(`  - Service packages: ${config.services.packages.length}`);

  // Before the upserts below, which find the logins by email: a database seeded
  // before #241 would otherwise get a second set beside the old one.
  const moved = await moveDemoAccounts(prisma, 'lumina-demo-salon');
  if (moved.length > 0) {
    console.log(`✅ Demo logins moved: now ${moved.join(', ')}`);
  }

  // Create demo users
  const ownerUser = await prisma.user.upsert({
    where: { email: DEMO_OWNER_EMAIL },
    update: {},
    create: {
      email: DEMO_OWNER_EMAIL,
      name: 'Sarah Johnson',
      password: await hash(DEMO_PASSWORD, 12),
      role: 'OWNER',
      emailVerified: new Date(),
    },
  });

  const staffUser1 = await prisma.user.upsert({
    where: { email: DEMO_MIKE_EMAIL },
    update: {},
    create: {
      email: DEMO_MIKE_EMAIL,
      name: 'Mike Rodriguez',
      password: await hash(DEMO_PASSWORD, 12),
      role: 'STAFF',
      emailVerified: new Date(),
    },
  });

  const staffUser2 = await prisma.user.upsert({
    where: { email: DEMO_EMMA_EMAIL },
    update: {},
    create: {
      email: DEMO_EMMA_EMAIL,
      name: 'Emma Chen',
      password: await hash(DEMO_PASSWORD, 12),
      role: 'STAFF',
      emailVerified: new Date(),
    },
  });

  console.log('✅ Created demo users');

  // Create demo business
  const demoBusiness = await prisma.business.upsert({
    where: { slug: 'lumina-demo-salon' },
    // Its logo and booking colour are set on every run, so a database seeded
    // before stage 5a (#158) shows the storefront too.
    update: { logo: DEMO_SALON_LOGO },
    create: {
      name: 'Lumina Demo Salon',
      logo: DEMO_SALON_LOGO,
      slug: 'lumina-demo-salon',
      description:
        'A modern full-service salon offering cutting-edge hair, nail, and beauty services.',
      email: DEMO_SALON_EMAIL,
      phone: '(555) 123-4567',
      website: DEMO_SALON_WEBSITE,
      address: '123 Beauty Street',
      city: 'San Francisco',
      state: 'CA',
      zipCode: '94102',
      country: 'US',
      timezone: 'America/Los_Angeles',
      financialModel: 'COMMISSION',
      currency: 'USD',
      bookingEnabled: true,
      onlineBooking: true,
      requireDeposit: false,
      operatingHours: {
        monday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
        tuesday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
        wednesday: { isOpen: true, openTime: '09:00', closeTime: '18:00' },
        thursday: { isOpen: true, openTime: '09:00', closeTime: '19:00' },
        friday: { isOpen: true, openTime: '09:00', closeTime: '19:00' },
        saturday: { isOpen: true, openTime: '08:00', closeTime: '17:00' },
        sunday: { isOpen: false, openTime: '10:00', closeTime: '16:00' },
      },
      primaryColor: brand.gold,
    },
  });

  console.log('✅ Created demo business');

  // Its booking page's colour (#158), on every run like its logo above, so a
  // database seeded before stage 5a shows the storefront without a refresh.
  await prisma.publicBookingConfig.updateMany({
    where: { businessId: demoBusiness.id },
    data: { brandPreset: DEMO_SALON_PRESET },
  });

  // The demo stylists' logins are stylists too (#161), so My day has a
  // column to show. On an already-seeded salon this links them now; on a
  // fresh one, once the staff below exist.
  await linkDemoStylists(demoBusiness.id, [staffUser1, staffUser2]);

  // Everything above is upserted; everything below is created, because the
  // factories generate fresh rows. Running this twice used to append a second
  // copy of the catalogue — six runs left 264 services, each name six times,
  // and the booking e2e could no longer find a uniquely named one. So a second
  // run stops here and changes nothing. `db:seed:refresh` removes the demo
  // salon first, for a fresh dataset.
  const existingStaff = await prisma.staff.count({
    where: { businessId: demoBusiness.id },
  });
  if (existingStaff > 0) {
    console.log(
      `ℹ️  The demo salon is already seeded (${existingStaff} staff). ` +
        'Nothing else changed. For a fresh dataset: npm run db:seed:refresh'
    );
    return;
  }

  // Initialize enhanced seed system with optimized batch processing
  const seedSystem = await initializeSeedSystem(prisma, demoBusiness.id);
  console.log('✅ Enhanced seed system initialized');

  // Start overall performance monitoring
  seedSystem.performanceMonitor.startOperation('comprehensive-seed');

  // Optimize database connections for batch operations
  await seedSystem.batchProcessor.optimizeForBatchOperations();

  // Create business-user relationships
  await prisma.businessUser.upsert({
    where: {
      businessId_userId: {
        businessId: demoBusiness.id,
        userId: ownerUser.id,
      },
    },
    update: {},
    create: {
      businessId: demoBusiness.id,
      userId: ownerUser.id,
      role: 'OWNER',
    },
  });

  await prisma.businessUser.upsert({
    where: {
      businessId_userId: {
        businessId: demoBusiness.id,
        userId: staffUser1.id,
      },
    },
    update: {},
    create: {
      businessId: demoBusiness.id,
      userId: staffUser1.id,
      role: 'STAFF',
    },
  });

  await prisma.businessUser.upsert({
    where: {
      businessId_userId: {
        businessId: demoBusiness.id,
        userId: staffUser2.id,
      },
    },
    update: {},
    create: {
      businessId: demoBusiness.id,
      userId: staffUser2.id,
      role: 'STAFF',
    },
  });

  console.log('✅ Created business-user relationships');

  // Create business opening hours.
  // Availability calculation reads these rows; without them every public
  // booking availability query returns no slots, so the booking flow cannot
  // be exercised at all. Mon-Fri 9-6, Sat 10-4, closed Sunday.
  const weeklyHours: Array<{
    dayOfWeek: number;
    openTime: string | null;
    closeTime: string | null;
    isClosed: boolean;
  }> = [
    { dayOfWeek: 0, openTime: null, closeTime: null, isClosed: true },
    { dayOfWeek: 1, openTime: '09:00', closeTime: '18:00', isClosed: false },
    { dayOfWeek: 2, openTime: '09:00', closeTime: '18:00', isClosed: false },
    { dayOfWeek: 3, openTime: '09:00', closeTime: '18:00', isClosed: false },
    { dayOfWeek: 4, openTime: '09:00', closeTime: '18:00', isClosed: false },
    { dayOfWeek: 5, openTime: '09:00', closeTime: '18:00', isClosed: false },
    { dayOfWeek: 6, openTime: '10:00', closeTime: '16:00', isClosed: false },
  ];

  for (const hours of weeklyHours) {
    await prisma.businessHours.upsert({
      where: {
        businessId_dayOfWeek: {
          businessId: demoBusiness.id,
          dayOfWeek: hours.dayOfWeek,
        },
      },
      update: {
        openTime: hours.openTime,
        closeTime: hours.closeTime,
        isClosed: hours.isClosed,
      },
      create: {
        businessId: demoBusiness.id,
        ...hours,
      },
    });
  }

  console.log('✅ Created business hours (Mon-Fri 9-6, Sat 10-4, closed Sun)');

  /*
   * Public booking configuration.
   *
   * `/book/[businessId]` calls getBusinessForPublicBooking, which throws
   * PublicBookingError("Public booking not enabled") unless a
   * PublicBookingConfig row exists with isEnabled true. There was no row, and
   * `isEnabled` defaults to FALSE, so the public booking page threw before
   * rendering anything — even though the API returned the business and its
   * services perfectly well. The page and the API disagreed about whether the
   * salon was bookable.
   */
  await prisma.publicBookingConfig.upsert({
    where: { businessId: demoBusiness.id },
    update: { isEnabled: true, brandPreset: DEMO_SALON_PRESET },
    create: {
      businessId: demoBusiness.id,
      isEnabled: true,
      brandPreset: DEMO_SALON_PRESET,
      advanceBookingDays: 60,
      // Low enough that a slot later today is still bookable, so the flow can
      // be exercised without waiting for tomorrow.
      minimumNoticeHours: 1,
      maxServicesPerBooking: 3,
      requirePhone: true,
      requireEmail: true,
      allowNotes: true,
    },
  });

  console.log('✅ Enabled public booking for the demo salon');

  // Generate comprehensive staff data using StaffFactory
  console.log('👥 Generating comprehensive staff profiles...');

  const { StaffFactory } = await import('./factories/staff-factory');
  const staffFactory = new StaffFactory(
    prisma,
    demoBusiness.id,
    config.staff.specialties
  );

  // Generate staff members with progress tracking
  const createdStaff = await staffFactory.generateBatch(
    config.staff.count,
    {},
    {
      batchSize: 2,
      maxConcurrency: 2,
      progressCallback: (processed, total) => {
        console.log(`  Generated ${processed}/${total} staff members`);
      },
    }
  );

  console.log(
    `✅ Generated ${createdStaff.length} comprehensive staff profiles`
  );

  /*
   * Weekly working schedules for each staff member.
   *
   * Without these the salon is unbookable. Business hours say when the SHOP is
   * open; StaffAvailability says when a given stylist is working, and the
   * availability calculator intersects the two. With zero rows here the
   * intersection is empty, so /api/public/booking/[id]/availability returns
   * 200 with an empty slot list and the booking page offers nothing to click —
   * which is exactly the state this seed left the app in.
   *
   * Schedules are staggered rather than uniform so the data exercises real
   * behaviour: part-timers, staggered starts, and a second weekday off. A
   * salon where everyone works identical hours hides bugs that a real one
   * would surface.
   */
  const staffSchedules = createdStaff.map((member, index) => {
    // Everyone works the weekdays the shop is open (Mon–Fri), plus Saturday
    // for roughly half the team. Sunday is closed, so nobody is scheduled.
    const worksSaturday = index % 2 === 0;
    // Stagger one weekday off per person across Tue–Fri, so no day loses
    // everyone and no day has the full roster.
    const dayOff = 2 + (index % 4);
    // Two of the team start late and finish late.
    const late = index % 3 === 0;

    const days: { dayOfWeek: number; startTime: string; endTime: string }[] =
      [];

    for (let dayOfWeek = 1; dayOfWeek <= 5; dayOfWeek++) {
      if (dayOfWeek === dayOff) continue;
      days.push({
        dayOfWeek,
        // Inside business hours (09:00–18:00) on both ends.
        startTime: late ? '11:00' : '09:00',
        endTime: late ? '18:00' : '16:00',
      });
    }

    if (worksSaturday) {
      // Saturday the shop runs 10:00–16:00.
      days.push({ dayOfWeek: 6, startTime: '10:00', endTime: '16:00' });
    }

    return { staffId: member.id, days };
  });

  let availabilityRows = 0;
  for (const schedule of staffSchedules) {
    for (const day of schedule.days) {
      await prisma.staffAvailability.create({
        data: {
          staffId: schedule.staffId,
          businessId: demoBusiness.id,
          dayOfWeek: day.dayOfWeek,
          startTime: day.startTime,
          endTime: day.endTime,
          isRecurring: true,
        },
      });
      availabilityRows += 1;
    }
  }

  console.log(
    `✅ Created ${availabilityRows} staff availability rows across ${createdStaff.length} staff`
  );

  // Keep the original staff for backward compatibility with existing appointments
  const staff1 =
    createdStaff.find(s => s.displayName.includes('Mike')) || createdStaff[0];
  const staff2 =
    createdStaff.find(s => s.displayName.includes('Emma')) || createdStaff[1];

  await linkDemoStylists(demoBusiness.id, [staffUser1, staffUser2]);

  // Generate comprehensive service menu using ServiceFactory
  console.log('🎨 Generating comprehensive service menu...');

  const { ServiceFactory } = await import('./factories/service-factory');
  const serviceFactory = new ServiceFactory(prisma, demoBusiness.id);

  // Generate all services (30+ services across 6+ categories)
  const createdServices = await serviceFactory.generateAllServices({
    includeSeasonalServices: true,
    includePricingTiers: true,
    includePackages: true,
  });

  // Generate service packages
  const servicePackages = await serviceFactory.generateServicePackages();

  console.log(
    `✅ Generated ${createdServices.length} services across ${serviceFactory.getAllCategories().length} categories`
  );
  console.log(`✅ Generated ${servicePackages.length} service packages`);

  // Assign services to staff based on their specialties
  console.log('🔗 Assigning services to staff based on specialties...');

  for (const staff of createdStaff) {
    // Find matching services for this staff member's title/specialty
    const staffTitle = staff.title?.toLowerCase() || '';
    let assignedServices: typeof createdServices = [];

    if (staffTitle.includes('hair') || staffTitle.includes('stylist')) {
      assignedServices = createdServices.filter(
        s => s.category === 'Hair' || s.category === 'Brows'
      );
    } else if (staffTitle.includes('nail')) {
      assignedServices = createdServices.filter(s => s.category === 'Nails');
    } else if (staffTitle.includes('colorist')) {
      assignedServices = createdServices.filter(
        s =>
          s.name.includes('Color') ||
          s.name.includes('Highlights') ||
          s.name.includes('Balayage')
      );
    } else if (staffTitle.includes('esthetician')) {
      assignedServices = createdServices.filter(
        s => s.category === 'Skincare' || s.category === 'Brows'
      );
    } else if (staffTitle.includes('massage')) {
      assignedServices = createdServices.filter(s => s.category === 'Massage');
    } else if (staffTitle.includes('lash')) {
      assignedServices = createdServices.filter(
        s => s.category === 'Lashes' || s.category === 'Brows'
      );
    } else {
      // Default assignment for other specialties - assign a few services from different categories
      const hairServices = createdServices
        .filter(s => s.category === 'Hair')
        .slice(0, 2);
      const nailServices = createdServices
        .filter(s => s.category === 'Nails')
        .slice(0, 1);
      const browServices = createdServices
        .filter(s => s.category === 'Brows')
        .slice(0, 1);
      assignedServices = [...hairServices, ...nailServices, ...browServices];
    }

    // Assign services to staff
    for (const service of assignedServices) {
      await prisma.staffService.upsert({
        where: {
          staffId_serviceId: {
            staffId: staff.id,
            serviceId: service.id,
          },
        },
        update: {},
        create: {
          staffId: staff.id,
          serviceId: service.id,
        },
      });
    }

    console.log(
      `  Assigned ${assignedServices.length} services to ${staff.displayName} (${staff.title})`
    );
  }

  console.log('✅ Assigned services to staff based on specialties');

  // Generate comprehensive client data using ClientFactory
  console.log('🧑‍🤝‍🧑 Generating comprehensive client data...');

  const { ClientFactory } = await import('./factories/client-factory');
  const clientFactory = new ClientFactory(
    prisma,
    demoBusiness.id,
    config.clients.demographics
  );

  await clientFactory.initialize();

  // Generate clients with progress tracking
  const createdClients = await clientFactory.generateClients(
    config.clients.count,
    {
      historicalMonths: config.appointments.historicalMonths,
      averageVisitsPerClient: 8,
    },
    (processed, total) => {
      if (processed % 10 === 0 || processed === total) {
        console.log(`  Generated ${processed}/${total} clients`);
      }
    }
  );

  console.log(
    `✅ Generated ${createdClients.length} comprehensive client profiles`
  );

  // Generate 6+ months of historical appointment data using AppointmentFactory
  console.log('📅 Generating 6+ months of historical appointment data...');

  const { AppointmentFactory } =
    await import('./factories/appointment-factory');
  const appointmentFactory = new AppointmentFactory(
    prisma,
    demoBusiness.id,
    config.appointments.patternsConfig
  );

  await appointmentFactory.initialize();

  // Calculate date range for historical appointments
  const now = new Date();
  const startDate = new Date(now);
  startDate.setMonth(
    startDate.getMonth() - config.appointments.historicalMonths
  );

  // Target 500+ appointments distributed across the historical period
  const targetAppointmentCount = 500;

  const historicalAppointments =
    await appointmentFactory.generateHistoricalAppointments(
      startDate,
      now,
      targetAppointmentCount,
      (processed, total) => {
        if (processed % 25 === 0 || processed === total) {
          console.log(
            `  Generated ${processed}/${total} historical appointments`
          );
        }
      }
    );

  console.log(
    `✅ Generated ${historicalAppointments.length} historical appointments`
  );

  // Create a few future appointments for demo purposes
  console.log('📅 Creating future appointments for demo...');

  // On the salon's clock: `setHours` used the server's, and a UTC server put
  // "tomorrow at 10" at 3 AM in Los Angeles (#134).
  const salonTime = (daysAhead: number, hour: number) =>
    DateTime.fromJSDate(now)
      .setZone(demoBusiness.timezone)
      .plus({ days: daysAhead })
      .set({ hour, minute: 0, second: 0, millisecond: 0 })
      .toJSDate();

  const futureAppointments = [
    {
      clientId: createdClients[0]!.id,
      staffId: staff1!.id,
      startTime: salonTime(1, 10),
      endTime: salonTime(1, 11),
      totalDuration: 60,
      totalPrice: 85.0,
      status: 'SCHEDULED' as const,
      serviceIds: [createdServices.find(s => s.name === 'Haircut & Style')!.id],
    },
    {
      clientId: createdClients[1]!.id,
      staffId: staff2!.id,
      startTime: salonTime(7, 14),
      endTime: salonTime(7, 15),
      totalDuration: 60,
      totalPrice: 45.0,
      status: 'SCHEDULED' as const,
      serviceIds: [createdServices.find(s => s.name === 'Gel Manicure')!.id],
    },
  ];

  for (const appointmentData of futureAppointments) {
    const { serviceIds, ...appointmentInfo } = appointmentData;

    const appointment = await prisma.appointment.create({
      data: {
        ...appointmentInfo,
        businessId: demoBusiness.id,
      },
    });

    // Add services to appointment
    for (const serviceId of serviceIds) {
      const service = createdServices.find(s => s.id === serviceId)!;
      await prisma.appointmentService.create({
        data: {
          appointmentId: appointment.id,
          serviceId: service.id,
          serviceName: service.name,
          price: service.price,
          duration: service.duration,
        },
      });
    }
  }

  console.log('✅ Created future demo appointments');

  // Generate comprehensive financial transaction system using TransactionFactory
  console.log('💰 Generating comprehensive financial transaction system...');

  const { TransactionFactory } =
    await import('./factories/transaction-factory');
  const transactionFactory = new TransactionFactory(
    prisma,
    demoBusiness.id,
    config.financial.paymentMethods,
    config.financial.transactionTypes
  );

  await transactionFactory.initialize();

  // Target 400+ financial transactions with varied payment methods
  const targetTransactionCount = 400;

  const financialTransactions =
    await transactionFactory.generateComprehensiveTransactions(
      targetTransactionCount,
      {
        startDate,
        endDate: now,
      },
      (processed, total) => {
        if (processed % 25 === 0 || processed === total) {
          console.log(
            `  Generated ${processed}/${total} financial transactions`
          );
        }
      }
    );

  console.log(
    `✅ Generated ${financialTransactions.length} comprehensive financial transactions`
  );

  // Parked feature surface (products, gift cards, promotions, marketing
  // campaigns, loyalty, communications) is intentionally not seeded. Those
  // features have no working UI and their factories were removed; the models
  // remain in schema.prisma under the PARKED section.

  // Verify data integrity
  const integrityCheck = await verifyDataIntegrity(prisma, demoBusiness.id);

  // End performance monitoring and generate report
  const totalClients = createdClients.length;
  const totalAppointments = historicalAppointments.length;
  const totalTransactions = financialTransactions.length;

  seedSystem.performanceMonitor.updateProgress(
    'comprehensive-seed',
    totalClients + totalAppointments + totalTransactions
  );

  const seedMetrics =
    seedSystem.performanceMonitor.endOperation('comprehensive-seed');

  // Generate and display performance report
  console.log('\n' + seedSystem.performanceMonitor.generateReport());

  // Cleanup batch processor resources
  await seedSystem.batchProcessor.cleanup();

  const duration = Date.now() - startTime;
  console.log(
    `\n🎉 Enhanced database seed completed successfully in ${duration}ms!`
  );
  console.log('\n📋 Demo Accounts:');
  console.log(`Owner: ${DEMO_OWNER_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`Staff 1: ${DEMO_MIKE_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`Staff 2: ${DEMO_EMMA_EMAIL} / ${DEMO_PASSWORD}`);

  // The public booking page is keyed by the business's cuid, not its slug, and
  // nothing in the app links to it — so without this the only way to find the
  // URL after seeding a deployed database is to query for the id by hand.
  console.log('\n🔗 Public booking page:');
  console.log(`   Business ID: ${demoBusiness.id}`);

  // Built from NEXT_PUBLIC_APP_URL, which comes from the local `.env` even when
  // DATABASE_URL points somewhere else. Seeding staging from a laptop therefore
  // prints a localhost host against a staging business id — the id above is the
  // authoritative part; put it after /book/ on whichever host you seeded.
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, '');
  console.log(
    `   ${appUrl ? `${appUrl}/book/${demoBusiness.id}` : `<host>/book/${demoBusiness.id}`}`
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async e => {
    console.error('❌ Seed failed:', e);
    await prisma.$disconnect();
    process.exit(1);
  });
