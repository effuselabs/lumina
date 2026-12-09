import { authorizeBusinessAccess } from '@/lib/auth/business-access';
import {
  LOGO_MAX_BYTES,
  LOGO_TYPES,
  LOGO_TYPES_LABEL,
  LogoImageError,
  processLogo,
} from '@/lib/branding/logo-image';
import { removeLogo, saveLogo } from '@/lib/services/business-settings';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

type Params = { params: Promise<{ businessId: string }> };

const MAX_MB = LOGO_MAX_BYTES / 1024 / 1024;

const uploadSchema = z.object({
  logo: z
    .instanceof(File, { message: 'Choose an image to upload.' })
    .refine(file => file.size > 0, 'That file is empty.')
    .refine(
      file => file.size <= LOGO_MAX_BYTES,
      `Logos can be up to ${MAX_MB} MB.`
    )
    .refine(
      file => (LOGO_TYPES as readonly string[]).includes(file.type),
      `Logos can be a ${LOGO_TYPES_LABEL}.`
    ),
});

const refuse = (userMessage: string, status = 400) =>
  NextResponse.json(
    { error: { type: 'VALIDATION_ERROR', userMessage } },
    { status }
  );

/**
 * POST /api/businesses/[businessId]/settings/logo — a new logo, as the form
 * field `logo` (#162). Re-encoded before it is stored; the declared type is
 * checked here and the real one again when it is decoded.
 */
export async function POST(request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  // Refused before the body is read: the form's own framing is small, so
  // anything far past the limit is not a logo.
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > LOGO_MAX_BYTES + 64 * 1024) {
    return refuse(`Logos can be up to ${MAX_MB} MB.`, 413);
  }

  const form = await request.formData().catch(() => null);
  const parsed = uploadSchema.safeParse({ logo: form?.get('logo') });
  if (!parsed.success) {
    return refuse(parsed.error.issues[0]?.message ?? 'Choose an image.');
  }

  try {
    const processed = await processLogo(
      Buffer.from(await parsed.data.logo.arrayBuffer())
    );
    const logo = await saveLogo(access.businessId, processed);
    return NextResponse.json({ logo });
  } catch (error) {
    if (error instanceof LogoImageError) return refuse(error.userMessage);
    throw error;
  }
}

/** DELETE /api/businesses/[businessId]/settings/logo — back to no logo. */
export async function DELETE(_request: NextRequest, props: Params) {
  const { businessId } = await props.params;
  const access = await authorizeBusinessAccess(businessId, {
    allowedRoles: ['OWNER', 'MANAGER'],
  });
  if (!access.ok) return access.response;

  await removeLogo(access.businessId);
  return NextResponse.json({ logo: null });
}
