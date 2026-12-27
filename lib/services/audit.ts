import { prisma } from '@/lib/prisma';

/**
 * Who took a client list in, took records out or deleted someone, and when
 * (#71). Counts and ids only: the log outlives a client asking to be deleted,
 * so it never says who they were.
 */
export async function recordAction(entry: {
  businessId: string;
  userId: string;
  action: 'CLIENTS_IMPORTED' | 'CLIENT_EXPORTED' | 'SALON_EXPORTED';
  resourceType: 'client' | 'business';
  resourceId?: string;
  metadata?: Record<string, number>;
}): Promise<void> {
  try {
    await prisma.auditLog.create({ data: entry });
  } catch (error) {
    // What was asked for has been done; say that it isn't on record.
    console.error(`${entry.action} wasn’t written to the audit log:`, error);
  }
}
