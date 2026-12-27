import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import { routeDevice } from '@/lib/device/device-cookies';
import { clientCardFor, seesHealthOf } from '@/lib/services/client-book';
import { forgetClient } from '@/lib/services/client-records';
import {
  clientDetailsSchema,
  updateClient,
} from '@/lib/services/client-details';
import { NextRequest, NextResponse } from 'next/server';

type Params = { params: Promise<{ businessId: string; clientId: string }> };

const notHere = () =>
  NextResponse.json({ error: 'Client not found' }, { status: 404 });

/**
 * GET /api/businesses/[businessId]/clients/[clientId] — a client's card
 * (#164): their details and visits. Prices only for those who see takings;
 * a shared front-desk device gets the private card (#163).
 */
export async function GET(request: NextRequest, props: Params) {
  const { businessId, clientId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;

  const card = await clientCardFor(access.businessId, clientId, {
    userId: access.userId,
    role: access.role,
    shared: routeDevice(request).shared,
  });
  return card ? NextResponse.json(card) : notHere();
}

/**
 * PATCH /api/businesses/[businessId]/clients/[clientId] — change a client's
 * details. Never from a shared device: it was sent the masked name, and
 * saving that back would overwrite the real one.
 */
export async function PATCH(request: NextRequest, props: Params) {
  const { businessId, clientId } = await props.params;
  const access = await authorizeBusinessAccess(businessId);
  if (!access.ok) return access.response;
  if (routeDevice(request).shared) {
    return NextResponse.json(
      { error: 'Change client details on your own device.' },
      { status: 403 }
    );
  }

  const parsed = clientDetailsSchema.safeParse(
    await request.json().catch(() => null)
  );
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      {
        error: issue?.message ?? 'Check the details',
        field: issue?.path[0] ?? null,
      },
      { status: 400 }
    );
  }

  // Someone who isn't shown it can't write over it unseen either.
  if (
    parsed.data.health !== undefined &&
    !(await seesHealthOf(access.businessId, clientId, access))
  ) {
    return NextResponse.json(
      {
        error:
          'Allergies and health are for their stylist, the owner and managers.',
      },
      { status: 403 }
    );
  }

  const result = await updateClient(access.businessId, clientId, parsed.data);
  if (!result) return notHere();
  if (!result.ok) {
    return NextResponse.json(
      {
        error: result.message,
        field: result.field,
        existingId: result.existingId,
      },
      { status: 409 }
    );
  }
  return NextResponse.json({ id: result.id });
}

/**
 * DELETE — delete a client and everything about them (#71), when they ask.
 * The owner's alone, and not from a shared device.
 */
export async function DELETE(request: NextRequest, props: Params) {
  const { businessId, clientId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER'],
  });
  if (!access.ok) return access.response;
  if (routeDevice(request).shared) {
    return NextResponse.json(
      { error: 'Delete a client on your own device.' },
      { status: 403 }
    );
  }

  const result = await forgetClient(access.businessId, clientId, access.userId);
  if (!result) return notHere();
  if (!result.ok) {
    return NextResponse.json(
      {
        error:
          result.toCome === 1
            ? 'They have a visit to come. Cancel it first.'
            : `They have ${result.toCome} visits to come. Cancel those first.`,
      },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
