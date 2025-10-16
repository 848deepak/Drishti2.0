import { NextRequest, NextResponse } from 'next/server';
import { saveSOSRoute } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sosId, orgId, origin, destination, etaMinutes } = body || {};
    if (!sosId || !orgId || !origin || !destination) {
      return NextResponse.json({ success: false, error: 'sosId, orgId, origin, destination required' }, { status: 400 });
    }
    // For MVP, store direct line route; hook into route optimization later
    const routeGeoJSON = {
      type: 'Feature',
      geometry: { type: 'LineString', coordinates: [origin, destination] },
      properties: { source: 'mvp-direct' }
    };

    await saveSOSRoute({ sosId, orgId, routeGeoJSON, etaMinutes: typeof etaMinutes === 'number' ? etaMinutes : null });
    return NextResponse.json({ success: true, data: { routeGeoJSON } });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ success: false, error: 'Failed to compute route' }, { status: 500 });
  }
}


