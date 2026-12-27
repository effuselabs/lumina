import { signOut } from '@/auth';
import { rememberSignOut } from '@/lib/auth/signed-out';
import { NextResponse } from 'next/server';

/** Without `redirect: false`, signOut throws its redirect: a 500 from here. */
async function endSession() {
  await signOut({ redirect: false });
  await rememberSignOut();
}

export async function POST() {
  try {
    await endSession();
    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: 'Failed to sign out' }, { status: 500 });
  }
}

export async function GET() {
  const home = new URL(
    '/',
    process.env.NEXTAUTH_URL || 'http://localhost:3000'
  );
  try {
    await endSession();
    return NextResponse.redirect(home);
  } catch {
    return NextResponse.redirect(home);
  }
}
