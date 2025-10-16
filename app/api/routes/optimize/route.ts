import { NextRequest, NextResponse } from 'next/server';
import { routingEngine } from '@/lib/routing-engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { origin, destination, algorithm = 'hybrid' } = body || {};
    
    if (!origin || !destination || !Array.isArray(origin) || !Array.isArray(destination)) {
      return NextResponse.json({ 
        success: false, 
        error: 'origin and destination arrays required' 
      }, { status: 400 });
    }

    const [originLng, originLat] = origin;
    const [destLng, destLat] = destination;

    if (!originLng || !originLat || !destLng || !destLat) {
      return NextResponse.json({ 
        success: false, 
        error: 'Invalid coordinates provided' 
      }, { status: 400 });
    }

    // Use our routing engine
    const route = await routingEngine.findRoute(
      { lat: originLat, lng: originLng },
      { lat: destLat, lng: destLng },
      { algorithm: algorithm as any }
    );

    return NextResponse.json({ 
      success: true, 
      data: route 
    });
  } catch (error) {
    console.error('Route optimization error:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'Failed to optimize route' 
    }, { status: 500 });
  }
}