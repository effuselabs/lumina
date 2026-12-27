import type { Prisma } from '@prisma/client';

// ============================================================================
// EXTENDED TYPES WITH RELATIONS
// ============================================================================

// User with all relations
export type UserWithRelations = Prisma.UserGetPayload<{
  include: {
    businesses: {
      include: {
        business: true;
      };
    };
  };
}>;
