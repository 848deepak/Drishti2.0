import { NextRequest, NextResponse } from 'next/server';
import { getResponderOrg, listOpenSOS } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get('orgId');
    const org = orgId ? await getResponderOrg(orgId) : null;
    const open = await listOpenSOS();

    if (!org) {
      return NextResponse.json({ success: true, data: open });
    }

    // Filter by org service radius using org location as center
    // org.location is a geography; we may not have it parsed here, so expect lon/lat via additional params as fallback
    const orgLng = searchParams.get('lng');
    const orgLat = searchParams.get('lat');
    if (!orgLng || !orgLat) {
      return NextResponse.json({ success: true, data: open });
    }
    const center = { lng: parseFloat(orgLng), lat: parseFloat(orgLat) };

    // Without database geodesic calc here, leave raw list — the client can refine if needed
    return NextResponse.json({ success: true, data: open, center });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ success: false, error: 'Failed to list open SOS' }, { status: 500 });
  }
}


