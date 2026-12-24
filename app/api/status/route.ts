import { NextResponse } from 'next/server';
import { aiConfig } from '@/lib/ai';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({
    ai: aiConfig(),
    storage: 'Local project database on this workstation (data/db.json). Uploaded datasets stay in data/uploads and data/datasets.',
    version: '1.0.0',
  });
}
