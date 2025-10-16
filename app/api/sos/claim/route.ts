import { NextRequest, NextResponse } from 'next/server';
import { claimSOS, saveSOSRoute } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sosId, orgId, routeGeoJSON, etaMinutes } = body || {};
    if (!sosId || !orgId) {
      return NextResponse.json({ success: false, error: 'sosId and orgId required' }, { status: 400 });
    }

    await claimSOS(sosId, orgId);
    if (routeGeoJSON) {
      await saveSOSRoute({ sosId, orgId, routeGeoJSON, etaMinutes: typeof etaMinutes === 'number' ? etaMinutes : null });
    }

    return NextResponse.json({ success: true });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ success: false, error: 'Failed to claim SOS' }, { status: 500 });
  }
}



