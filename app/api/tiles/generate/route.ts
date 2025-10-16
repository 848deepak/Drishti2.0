import { NextRequest, NextResponse } from 'next/server';
import { h3Grid, CITY_BOUNDS } from '@/lib/h3-grid';
import { tileEngine } from '@/lib/tile-engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { city_name, bounds } = body;

    // Validation
    if (!city_name) {
      return NextResponse.json(
        { success: false, error: 'City name is required' },
        { status: 400 }
      );
    }

    // Get bounds from predefined or custom
    const cityBounds = bounds || CITY_BOUNDS[city_name.toLowerCase() as keyof typeof CITY_BOUNDS];

    if (!cityBounds) {
      return NextResponse.json(
        { success: false, error: 'City bounds not found. Provide custom bounds or use a predefined city.' },
        { status: 400 }
      );
    }

    console.log(`Starting grid generation for ${city_name}...`);

    // Generate tiles
    const tilesCreated = await h3Grid.generateCityGrid(city_name, cityBounds);

    console.log(`Grid generation complete. ${tilesCreated} tiles created.`);
    console.log('Starting station coverage calculation...');

    // Calculate station coverage
    const coverageCreated = await tileEngine.calculateStationCoverage();

    console.log(`Coverage calculation complete. ${coverageCreated} coverage records created.`);

    return NextResponse.json({
      success: true,
      data: {
        city_name,
        tiles_created: tilesCreated,
        coverage_records: coverageCreated
      }
    });

  } catch (error) {
    console.error('Generate grid error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


