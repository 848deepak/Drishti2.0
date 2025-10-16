import { NextRequest, NextResponse } from 'next/server';
import { aiEngine, FirePredictionInput } from '@/lib/ai-engine';
import { weatherService } from '@/lib/weather-service';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      wind_speed,
      wind_direction,
      humidity,
      temperature,
      fire_origin,
      fuel_type,
      terrain_slope,
      time_since_ignition
    } = body;

    // Validate required fields
    if (!fire_origin || !Array.isArray(fire_origin) || fire_origin.length !== 2) {
      return NextResponse.json(
        { success: false, error: 'fire_origin [lng, lat] is required' },
        { status: 400 }
      );
    }

    // Get current weather data if not provided
    let weatherData;
    if (!wind_speed || !humidity || !temperature) {
      try {
        weatherData = await weatherService.getCurrentWeather(fire_origin[1], fire_origin[0]);
      } catch (error) {
        console.warn('Failed to fetch weather data, using provided values');
      }
    }

    // Prepare input for AI engine
    const input: FirePredictionInput = {
      wind_speed: wind_speed || weatherData?.wind_speed || 5.0,
      wind_direction: wind_direction || weatherData?.wind_direction || 0,
      humidity: humidity || weatherData?.humidity || 50,
      temperature: temperature || weatherData?.temperature || 25,
      fire_origin: fire_origin as [number, number],
      fuel_type: fuel_type || 'dry_grass',
      terrain_slope: terrain_slope || 0,
      time_since_ignition: time_since_ignition || 30
    };

    // Validate input ranges
    if (input.wind_speed < 0 || input.wind_speed > 50) {
      return NextResponse.json(
        { success: false, error: 'wind_speed must be between 0 and 50 m/s' },
        { status: 400 }
      );
    }

    if (input.humidity < 0 || input.humidity > 100) {
      return NextResponse.json(
        { success: false, error: 'humidity must be between 0 and 100%' },
        { status: 400 }
      );
    }

    if (input.temperature < -50 || input.temperature > 60) {
      return NextResponse.json(
        { success: false, error: 'temperature must be between -50 and 60°C' },
        { status: 400 }
      );
    }

    // Run fire prediction
    const prediction = await aiEngine.predictFire(input);

    return NextResponse.json({
      success: true,
      data: {
        prediction_id: `fire_${Date.now()}`,
        input_data: input,
        predicted_spread_zone: prediction.predicted_spread_zone,
        confidence_score: prediction.confidence_score,
        estimated_spread_time: prediction.estimated_spread_time,
        evacuation_zones: prediction.evacuation_zones,
        safe_routes: prediction.safe_routes,
        risk_level: prediction.risk_level,
        weather_data: weatherData,
        recommendations: generateFireRecommendations(prediction, input)
      }
    });

  } catch (error) {
    console.error('Fire prediction error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to predict fire spread' },
      { status: 500 }
    );
  }
}

function generateFireRecommendations(prediction: any, input: FirePredictionInput): string[] {
  const recommendations: string[] = [];

  // Risk-based recommendations
  switch (prediction.risk_level) {
    case 'critical':
      recommendations.push('IMMEDIATE EVACUATION REQUIRED - Fire spreading rapidly');
      recommendations.push('Alert all emergency services and nearby residents');
      recommendations.push('Close all roads within 2km radius of fire origin');
      break;
    case 'high':
      recommendations.push('Prepare for evacuation - Monitor fire spread closely');
      recommendations.push('Deploy fire suppression teams to containment lines');
      recommendations.push('Alert residents in high-risk areas');
      break;
    case 'medium':
      recommendations.push('Monitor fire development and weather conditions');
      recommendations.push('Prepare evacuation plans for affected areas');
      recommendations.push('Deploy initial fire suppression resources');
      break;
    case 'low':
      recommendations.push('Continue monitoring fire development');
      recommendations.push('Prepare standard fire response protocols');
      break;
  }

  // Weather-based recommendations
  if (input.wind_speed > 15) {
    recommendations.push('High wind speeds detected - Fire may spread unpredictably');
  }

  if (input.humidity < 30) {
    recommendations.push('Low humidity conditions - Increased fire risk');
  }

  if (input.temperature > 35) {
    recommendations.push('High temperature conditions - Fire may spread faster');
  }

  // Fuel type recommendations
  switch (input.fuel_type) {
    case 'dry_grass':
      recommendations.push('Dry grass fuel - Fire may spread quickly but burn out fast');
      break;
    case 'forest':
      recommendations.push('Forest fuel - High intensity fire with long duration');
      break;
    case 'urban':
      recommendations.push('Urban fuel - Complex fire with multiple hazards');
      break;
    case 'agricultural':
      recommendations.push('Agricultural fuel - Consider crop protection measures');
      break;
  }

  return recommendations;
}
