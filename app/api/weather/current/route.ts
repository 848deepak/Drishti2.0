import { NextRequest, NextResponse } from 'next/server';
import { weatherService } from '@/lib/weather-service';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const lat = parseFloat(searchParams.get('lat') || '');
    const lng = parseFloat(searchParams.get('lng') || '');

    if (isNaN(lat) || isNaN(lng)) {
      return NextResponse.json(
        { success: false, error: 'lat and lng parameters are required' },
        { status: 400 }
      );
    }

    if (lat < -90 || lat > 90) {
      return NextResponse.json(
        { success: false, error: 'lat must be between -90 and 90' },
        { status: 400 }
      );
    }

    if (lng < -180 || lng > 180) {
      return NextResponse.json(
        { success: false, error: 'lng must be between -180 and 180' },
        { status: 400 }
      );
    }

    const weatherData = await weatherService.getCurrentWeather(lat, lng);
    const emergencyAnalysis = weatherService.analyzeWeatherForEmergency(weatherData);

    return NextResponse.json({
      success: true,
      data: {
        weather: weatherData,
        emergency_analysis: emergencyAnalysis,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Weather fetch error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch weather data' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { locations } = body;

    if (!Array.isArray(locations) || locations.length === 0) {
      return NextResponse.json(
        { success: false, error: 'locations array is required' },
        { status: 400 }
      );
    }

    if (locations.length > 10) {
      return NextResponse.json(
        { success: false, error: 'Maximum 10 locations allowed per request' },
        { status: 400 }
      );
    }

    // Validate location format
    for (const location of locations) {
      if (!location.lat || !location.lng) {
        return NextResponse.json(
          { success: false, error: 'Each location must have lat and lng properties' },
          { status: 400 }
        );
      }

      if (location.lat < -90 || location.lat > 90 || location.lng < -180 || location.lng > 180) {
        return NextResponse.json(
          { success: false, error: 'Invalid lat/lng values' },
          { status: 400 }
        );
      }
    }

    const weatherData = await weatherService.getBatchWeatherData(locations);

    return NextResponse.json({
      success: true,
      data: {
        locations: weatherData,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Batch weather fetch error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch batch weather data' },
      { status: 500 }
    );
  }
}
