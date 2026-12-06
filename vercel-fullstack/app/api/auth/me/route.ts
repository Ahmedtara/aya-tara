import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';

export async function GET() {
  const user = await requireUser();
  return NextResponse.json({ user: user ?? null });
}
