import { NextRequest, NextResponse } from 'next/server';
import { getRoadSegments, getHazardScenario } from '@/lib/supabase';
import { DRTCCRAlgorithm } from '@/lib/drtccr';
import { Feature, LineString } from 'geojson';

export async function POST(request: NextRequest) {
  const startTime = Date.now();
  
  try {
    const { origin, destination, scenarioId } = await request.json();
    
    if (!origin || !destination || !scenarioId) {
      return NextResponse.json(
        { success: false, error: 'Origin, destination, and scenarioId are required' },
        { status: 400 }
      );
    }

    // Fetch road segments and scenario data
    const [roadSegments, scenario] = await Promise.all([
      getRoadSegments(),
      getHazardScenario(scenarioId)
    ]);

    if (!scenario) {
      return NextResponse.json(
        { success: false, error: 'Scenario not found' },
        { status: 404 }
      );
    }

    // Initialize DRTCCR algorithm
    const algorithm = new DRTCCRAlgorithm(roadSegments);

    // Calculate static route (baseline)
    const staticRoute = algorithm.calculateStaticRoute(origin, destination);
    
    // Calculate optimized route with hazards
    const optimizedRoute = algorithm.calculateOptimalRoute(
      origin, 
      destination, 
      scenario.affected_segments
    );

    if (!optimizedRoute || !staticRoute) {
      return NextResponse.json(
        { success: false, error: 'No route found' },
        { status: 404 }
      );
    }

    // Calculate metrics and KPIs
    const metrics = algorithm.getRouteMetrics(optimizedRoute, staticRoute);
    
    // Create GeoJSON route
    const routeGeoJSON: Feature<LineString> = {
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          origin,
          destination // Simplified for MVP - in production, this would be the actual path coordinates
        ]
      },
      properties: {
        segments: optimizedRoute.segments,
        totalTime: optimizedRoute.totalWeight,
        distance: metrics.distance
      }
    };

    const calculationTime = Date.now() - startTime;
    
    return NextResponse.json({
      success: true,
      data: {
        route: routeGeoJSON,
        metrics: {
          distance: metrics.distance,
          estimatedTime: metrics.estimatedTime,
          segmentsPassed: metrics.segmentsPassed,
        },
        kpis: {
          timeSavedVsStatic: metrics.timeSavedVsStatic,
          totalEvacueesServed: metrics.totalEvacueesServed,
          riskReduction: metrics.riskReduction,
        },
        performance: {
          calculationTimeMs: calculationTime,
          underOneSecond: calculationTime < 1000
        }
      },
    });
  } catch (error) {
    console.error('Error calculating route:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to calculate route' 
      },
      { status: 500 }
    );
  }
}
