import { NextRequest, NextResponse } from 'next/server';
import { aiEngine, FloodPredictionInput } from '@/lib/ai-engine';
import { weatherService } from '@/lib/weather-service';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      rainfall_intensity,
      elevation_map,
      river_proximity,
      soil_saturation,
      location,
      drainage_capacity,
      urban_density
    } = body;

    // Validate required fields
    if (!location || !Array.isArray(location) || location.length !== 2) {
      return NextResponse.json(
        { success: false, error: 'location [lng, lat] is required' },
        { status: 400 }
      );
    }

    // Get current weather data if not provided
    let weatherData;
    if (!rainfall_intensity) {
      try {
        weatherData = await weatherService.getCurrentWeather(location[1], location[0]);
      } catch (error) {
        console.warn('Failed to fetch weather data, using provided values');
      }
    }

    // Generate elevation map if not provided (simplified)
    const elevationData = elevation_map || generateMockElevationMap(location as [number, number]);

    // Prepare input for AI engine
    const input: FloodPredictionInput = {
      rainfall_intensity: rainfall_intensity || weatherData?.precipitation || 0,
      elevation_map: elevationData,
      river_proximity: river_proximity || 1000, // Default 1km
      soil_saturation: soil_saturation || 30, // Default 30%
      location: location as [number, number],
      drainage_capacity: drainage_capacity || 50, // Default 50 m³/s
      urban_density: urban_density || 1000 // Default 1000 buildings/km²
    };

    // Validate input ranges
    if (input.rainfall_intensity < 0 || input.rainfall_intensity > 200) {
      return NextResponse.json(
        { success: false, error: 'rainfall_intensity must be between 0 and 200 mm/hour' },
        { status: 400 }
      );
    }

    if (input.soil_saturation < 0 || input.soil_saturation > 100) {
      return NextResponse.json(
        { success: false, error: 'soil_saturation must be between 0 and 100%' },
        { status: 400 }
      );
    }

    if (input.river_proximity < 0 || input.river_proximity > 50000) {
      return NextResponse.json(
        { success: false, error: 'river_proximity must be between 0 and 50000 meters' },
        { status: 400 }
      );
    }

    // Run flood prediction
    const prediction = await aiEngine.predictFlood(input);

    return NextResponse.json({
      success: true,
      data: {
        prediction_id: `flood_${Date.now()}`,
        input_data: input,
        risk_level: prediction.risk_level,
        flood_probability: prediction.flood_probability,
        safe_high_points: prediction.safe_high_points,
        evacuation_priority: prediction.evacuation_priority,
        estimated_flood_depth: prediction.estimated_flood_depth,
        affected_area: prediction.affected_area,
        weather_data: weatherData,
        recommendations: generateFloodRecommendations(prediction, input)
      }
    });

  } catch (error) {
    console.error('Flood prediction error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to predict flood risk' },
      { status: 500 }
    );
  }
}

function generateMockElevationMap(location: [number, number]): number[][] {
  // Generate a simple 5x5 elevation grid around the location
  const [lng, lat] = location;
  const gridSize = 5;
  const cellSize = 0.001; // ~100m per cell
  const elevationMap: number[][] = [];

  for (let i = 0; i < gridSize; i++) {
    const row: number[] = [];
    for (let j = 0; j < gridSize; j++) {
      // Create elevation variation (mock data)
      const baseElevation = 300; // Base elevation for Chandigarh
      const variation = Math.sin((i / gridSize) * Math.PI) * Math.cos((j / gridSize) * Math.PI) * 20;
      row.push(baseElevation + variation);
    }
    elevationMap.push(row);
  }

  return elevationMap;
}

function generateFloodRecommendations(prediction: any, input: FloodPredictionInput): string[] {
  const recommendations: string[] = [];

  // Risk-based recommendations
  switch (prediction.risk_level) {
    case 'critical':
      recommendations.push('IMMEDIATE EVACUATION REQUIRED - Critical flood risk');
      recommendations.push('Alert all emergency services and residents');
      recommendations.push('Close all roads in flood-prone areas');
      recommendations.push('Deploy rescue teams to high-risk zones');
      break;
    case 'high':
      recommendations.push('Prepare for evacuation - High flood risk');
      recommendations.push('Monitor water levels continuously');
      recommendations.push('Alert residents in flood-prone areas');
      recommendations.push('Prepare emergency shelters');
      break;
    case 'medium':
      recommendations.push('Monitor flood conditions closely');
      recommendations.push('Prepare evacuation plans for affected areas');
      recommendations.push('Check drainage systems and flood barriers');
      break;
    case 'low':
      recommendations.push('Continue monitoring rainfall and water levels');
      recommendations.push('Maintain standard flood preparedness protocols');
      break;
  }

  // Rainfall-based recommendations
  if (input.rainfall_intensity > 50) {
    recommendations.push('Heavy rainfall detected - Flash flood risk');
  } else if (input.rainfall_intensity > 25) {
    recommendations.push('Moderate rainfall - Monitor for flooding');
  }

  // Soil saturation recommendations
  if (input.soil_saturation > 80) {
    recommendations.push('High soil saturation - Reduced water absorption capacity');
  }

  // River proximity recommendations
  if (input.river_proximity < 500) {
    recommendations.push('Close to river - Monitor river levels closely');
  }

  // Urban density recommendations
  if (input.urban_density && input.urban_density > 2000) {
    recommendations.push('High urban density - Increased flood impact risk');
  }

  // Drainage capacity recommendations
  if (input.drainage_capacity && input.drainage_capacity < 30) {
    recommendations.push('Limited drainage capacity - Higher flood risk');
  }

  // Evacuation priority recommendations
  if (prediction.evacuation_priority >= 4) {
    recommendations.push('High evacuation priority - Begin evacuation procedures');
  } else if (prediction.evacuation_priority >= 3) {
    recommendations.push('Medium evacuation priority - Prepare evacuation plans');
  }

  return recommendations;
}
