import { NextRequest, NextResponse } from 'next/server';
import { h3Grid } from '@/lib/h3-grid';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ tile_id: string }> }
) {
  try {
    const { tile_id: tileId } = await params;

    if (!tileId) {
      return NextResponse.json(
        { success: false, error: 'Tile ID is required' },
        { status: 400 }
      );
    }

    const center = h3Grid.getCellCenter(tileId);
    const tile = await h3Grid.getTileByLocation(center.lng, center.lat);

    if (!tile) {
      return NextResponse.json(
        { success: false, error: 'Tile not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: tile
    });

  } catch (error) {
    console.error('Get tile error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

