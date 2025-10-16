import { NextRequest, NextResponse } from 'next/server';
import { mlPipeline } from '@/lib/ml-pipeline';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { city_name } = body;

    if (!city_name) {
      return NextResponse.json(
        { success: false, error: 'City name is required' },
        { status: 400 }
      );
    }

    console.log(`Starting ML prediction pipeline for ${city_name}...`);

    const predictionsCreated = await mlPipeline.runPredictionPipeline(city_name);

    return NextResponse.json({
      success: true,
      data: {
        city_name,
        predictions_created: predictionsCreated
      }
    });

  } catch (error) {
    console.error('ML prediction error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


