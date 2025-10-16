import { NextRequest, NextResponse } from 'next/server';
import { getSOSStatus } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sosId = searchParams.get('sosId');
    if (!sosId) {
      return NextResponse.json({ success: false, error: 'sosId required' }, { status: 400 });
    }
    const status = await getSOSStatus(sosId);
    return NextResponse.json({ success: true, data: status });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ success: false, error: 'Failed to fetch status' }, { status: 500 });
  }
}


