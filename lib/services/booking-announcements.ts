import { appUrl } from '@/lib/app-url';
import { manageVisit } from '@/lib/booking/visit-link';
import { prisma } from '@/lib/prisma';
import {
  DATE_FORMAT,
  TIME_FORMAT,
  inBusinessZone,
} from '@/lib/email/appointment-time';
import { emailService } from '@/lib/email/email-service';
import { salonRecipientsForBooking } from '@/lib/email/salon-recipients';
import type { BookedVisit } from './booking-engine';
import { dateKeyIn } from './business-time';

/**
 * Who hears about a booking once it is made, the same way whether it was
 * booked online or at the desk: the client by email, when there is an
 * address; the stylist by a notification in the app; and the stylist and
 * the owners by email. At the desk, whoever made the booking is left out of
 * that last list — they know.
 *
 * Every step is guarded. By now the appointment exists, and anything that
 * throws past this point would tell someone who is booked that they are not.
 */
export async function announceBooking(
  visit: BookedVisit,
  options: { notes?: string; bookedByEmail?: string } = {}
): Promise<{ confirmationSent: boolean }> {
  const { appointment, business, client, staff, services } = visit;
  const date = inBusinessZone(
    appointment.startTime,
    business.timezone,
    DATE_FORMAT
  );
  const time = inBusinessZone(
    appointment.startTime,
    business.timezone,
    TIME_FORMAT
  );
  const clientName = `${client.firstName} ${client.lastName}`.trim();
  const serviceName = services.map(service => service.name).join(', ');

  let confirmationSent = false;
  if (client.email) {
    try {
      const result = await emailService.sendBookingConfirmation({
        businessId: business.id,
        customerName: clientName,
        customerEmail: client.email,
        businessName: business.name,
        serviceName,
        staffName: staff.displayName,
        appointmentDate: date,
        appointmentTime: time,
        duration: visit.totalDuration,
        price: visit.totalPrice,
        currency: business.currency,
        policies: business.policies,
        businessAddress: business.address,
        businessPhone: business.phone,
        businessEmail: business.email,
        appointmentId: appointment.confirmationNumber,
        notes: options.notes,
        manage: manageVisit(appointment, business),
      });
      confirmationSent = result.success;
    } catch (error) {
      console.error('Failed to send confirmation email:', error);
    }
  }

  try {
    await prisma.staffNotification.create({
      data: {
        businessId: business.id,
        staffId: staff.id,
        type: 'NEW_BOOKING',
        title: 'New appointment',
        message: `New appointment scheduled with ${clientName} for ${serviceName} on ${date} at ${time}.`,
        metadata: {
          appointmentId: appointment.id,
          confirmationNumber: appointment.confirmationNumber,
          clientName,
          services: services.map(service => service.name),
          dateTime: appointment.startTime.toISOString(),
          totalPrice: visit.totalPrice,
        },
        isRead: false,
        priority: 'NORMAL',
      },
    });
  } catch (error) {
    console.error('Failed to create the staff notification:', error);
  }

  // The notification above is only seen by someone already looking at the
  // dashboard; an owner on the shop floor finds out from their inbox.
  try {
    const bookedBy = options.bookedByEmail?.toLowerCase();
    const recipients = (
      await salonRecipientsForBooking(business.id, staff.id)
    ).filter(recipient => recipient.email.toLowerCase() !== bookedBy);
    if (recipients.length > 0) {
      await emailService.sendSalonAlert(
        recipients,
        {
          businessId: business.id,
          businessName: business.name,
          appointmentId: appointment.id,
          confirmationNumber: appointment.confirmationNumber,
          clientName,
          clientEmail: client.email,
          clientPhone: client.phone || undefined,
          serviceName,
          staffName: staff.displayName,
          appointmentDate: date,
          appointmentTime: time,
          price: visit.totalPrice,
          currency: business.currency,
          notes: options.notes,
          viewLink: appUrl(
            `/dashboard/${business.slug}/appointments/calendar?date=${dateKeyIn(appointment.startTime, business.timezone)}`
          ),
        },
        'booked'
      );
    }
  } catch (error) {
    console.error('Failed to email the salon:', error);
  }

  return { confirmationSent };
}
