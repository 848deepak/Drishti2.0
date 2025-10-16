import { NextRequest, NextResponse } from 'next/server';
import { getHazardScenario } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const { scenarioId } = await request.json();
    
    if (!scenarioId) {
      return NextResponse.json(
        { success: false, error: 'Scenario ID is required' },
        { status: 400 }
      );
    }

    const scenario = await getHazardScenario(scenarioId);
    
    if (!scenario) {
      return NextResponse.json(
        { success: false, error: 'Scenario not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: {
        affectedSegments: scenario.affected_segments,
        hazardZones: scenario.hazard_zones,
      },
    });
  } catch (error) {
    console.error('Error fetching hazard simulation:', error);
    return NextResponse.json(
      { 
        success: false, 
        error: 'Failed to fetch hazard simulation' 
      },
      { status: 500 }
    );
  }
}
