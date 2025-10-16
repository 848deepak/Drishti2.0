import { NextRequest, NextResponse } from 'next/server';
import { mlPipeline } from '@/lib/ml-pipeline';
import { h3Grid } from '@/lib/h3-grid';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const tileId = searchParams.get('tile_id');
    const lat = searchParams.get('lat');
    const lng = searchParams.get('lng');
    const hazardType = searchParams.get('hazard_type');
    const radiusKm = searchParams.get('radius_km');

    // Get predictions for specific tile
    if (tileId) {
      const predictions = await mlPipeline.getLatestPredictions(tileId);
      return NextResponse.json({
        success: true,
        data: { predictions }
      });
    }

    // Get predictions for location
    if (lat && lng) {
      const latitude = parseFloat(lat);
      const longitude = parseFloat(lng);
      const radius = radiusKm ? parseFloat(radiusKm) : 5;

      const tiles = await h3Grid.getTilesInRadius(latitude, longitude, radius);
      const allPredictions = [];

      for (const tile of tiles) {
        const predictions = await mlPipeline.getLatestPredictions(tile.tile_id);
        allPredictions.push(...predictions);
      }

      return NextResponse.json({
        success: true,
        data: {
          location: { lat: latitude, lng: longitude },
          radius_km: radius,
          tiles_checked: tiles.length,
          predictions: allPredictions
        }
      });
    }

    // Get high-risk tiles
    const minProbability = searchParams.get('min_probability');
    const highRiskTiles = await mlPipeline.getHighRiskTiles(
      hazardType || undefined,
      minProbability ? parseFloat(minProbability) : 0.5
    );

    return NextResponse.json({
      success: true,
      data: { high_risk_tiles: highRiskTiles }
    });

  } catch (error) {
    console.error('Get predictions error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


