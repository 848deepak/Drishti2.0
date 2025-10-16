import { NextRequest, NextResponse } from 'next/server';
import { updateSOSStatus } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const { sosId, status } = await request.json();
    if (!sosId || !status) {
      return NextResponse.json({ success: false, error: 'sosId and status required' }, { status: 400 });
    }
    if (!['open','claimed','resolved','cancelled'].includes(status)) {
      return NextResponse.json({ success: false, error: 'invalid status' }, { status: 400 });
    }
    await updateSOSStatus(sosId, status);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ success: false, error: 'Failed to update status' }, { status: 500 });
  }
}


