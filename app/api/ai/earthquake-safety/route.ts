import { NextRequest, NextResponse } from 'next/server';
import { aiEngine, EarthquakeSafetyInput } from '@/lib/ai-engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      earthquake_intensity,
      building_density,
      terrain_type,
      location,
      current_time,
      building_age,
      infrastructure_quality
    } = body;

    // Validate required fields
    if (!location || !Array.isArray(location) || location.length !== 2) {
      return NextResponse.json(
        { success: false, error: 'location [lng, lat] is required' },
        { status: 400 }
      );
    }

    if (!earthquake_intensity) {
      return NextResponse.json(
        { success: false, error: 'earthquake_intensity is required' },
        { status: 400 }
      );
    }

    // Prepare input for AI engine
    const input: EarthquakeSafetyInput = {
      earthquake_intensity: earthquake_intensity,
      building_density: building_density || 1500, // Default 1500 buildings/km²
      terrain_type: terrain_type || 'soil',
      location: location as [number, number],
      current_time: current_time || new Date().toISOString(),
      building_age: building_age || 20, // Default 20 years
      infrastructure_quality: infrastructure_quality || 'fair'
    };

    // Validate input ranges
    if (input.earthquake_intensity < 1 || input.earthquake_intensity > 10) {
      return NextResponse.json(
        { success: false, error: 'earthquake_intensity must be between 1 and 10 (Richter scale)' },
        { status: 400 }
      );
    }

    if (input.building_density < 0 || input.building_density > 10000) {
      return NextResponse.json(
        { success: false, error: 'building_density must be between 0 and 10000 buildings/km²' },
        { status: 400 }
      );
    }

    if (!['rock', 'soil', 'sand', 'clay'].includes(input.terrain_type)) {
      return NextResponse.json(
        { success: false, error: 'terrain_type must be one of: rock, soil, sand, clay' },
        { status: 400 }
      );
    }

    if (input.building_age && (input.building_age < 0 || input.building_age > 200)) {
      return NextResponse.json(
        { success: false, error: 'building_age must be between 0 and 200 years' },
        { status: 400 }
      );
    }

    if (input.infrastructure_quality && !['poor', 'fair', 'good', 'excellent'].includes(input.infrastructure_quality)) {
      return NextResponse.json(
        { success: false, error: 'infrastructure_quality must be one of: poor, fair, good, excellent' },
        { status: 400 }
      );
    }

    // Run earthquake safety analysis
    const analysis = await aiEngine.analyzeEarthquake(input);

    return NextResponse.json({
      success: true,
      data: {
        analysis_id: `earthquake_${Date.now()}`,
        input_data: input,
        nearest_safe_zones: analysis.nearest_safe_zones,
        stability_score: analysis.stability_score,
        evacuation_route: analysis.evacuation_route,
        building_risk_assessment: analysis.building_risk_assessment,
        estimated_damage_level: analysis.estimated_damage_level,
        recommendations: generateEarthquakeRecommendations(analysis, input)
      }
    });

  } catch (error) {
    console.error('Earthquake safety analysis error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to analyze earthquake safety' },
      { status: 500 }
    );
  }
}

function generateEarthquakeRecommendations(analysis: any, input: EarthquakeSafetyInput): string[] {
  const recommendations: string[] = [];

  // Intensity-based recommendations
  if (input.earthquake_intensity >= 8) {
    recommendations.push('CATASTROPHIC EARTHQUAKE - Immediate evacuation required');
    recommendations.push('Alert all emergency services and international aid');
    recommendations.push('Evacuate all buildings immediately');
    recommendations.push('Prepare for widespread infrastructure damage');
  } else if (input.earthquake_intensity >= 7) {
    recommendations.push('MAJOR EARTHQUAKE - Evacuate high-risk buildings');
    recommendations.push('Alert emergency services and prepare for significant damage');
    recommendations.push('Evacuate older buildings and high-rise structures');
    recommendations.push('Prepare emergency shelters and medical facilities');
  } else if (input.earthquake_intensity >= 6) {
    recommendations.push('STRONG EARTHQUAKE - Assess building damage');
    recommendations.push('Evacuate damaged or unstable buildings');
    recommendations.push('Check for gas leaks and electrical hazards');
    recommendations.push('Prepare for aftershocks');
  } else if (input.earthquake_intensity >= 5) {
    recommendations.push('MODERATE EARTHQUAKE - Check for damage');
    recommendations.push('Inspect buildings for structural damage');
    recommendations.push('Be prepared for aftershocks');
    recommendations.push('Monitor for secondary hazards');
  } else {
    recommendations.push('LIGHT EARTHQUAKE - Continue normal operations');
    recommendations.push('Monitor for aftershocks');
    recommendations.push('Check for minor damage');
  }

  // Stability score recommendations
  if (analysis.stability_score < 0.3) {
    recommendations.push('LOW STABILITY - High risk of building collapse');
    recommendations.push('Evacuate immediately and avoid buildings');
  } else if (analysis.stability_score < 0.5) {
    recommendations.push('MODERATE STABILITY - Exercise caution around buildings');
    recommendations.push('Avoid entering damaged structures');
  } else if (analysis.stability_score < 0.7) {
    recommendations.push('FAIR STABILITY - Some buildings may be safe');
    recommendations.push('Inspect buildings before entering');
  } else {
    recommendations.push('GOOD STABILITY - Most buildings should be safe');
    recommendations.push('Continue with standard safety protocols');
  }

  // Building density recommendations
  if (input.building_density > 3000) {
    recommendations.push('High building density - Increased collapse risk');
    recommendations.push('Focus evacuation on high-rise buildings');
  } else if (input.building_density > 2000) {
    recommendations.push('Medium building density - Moderate collapse risk');
    recommendations.push('Prioritize evacuation of older buildings');
  }

  // Terrain type recommendations
  switch (input.terrain_type) {
    case 'sand':
      recommendations.push('Sandy terrain - High liquefaction risk');
      recommendations.push('Avoid areas near water bodies');
      break;
    case 'clay':
      recommendations.push('Clay terrain - Moderate liquefaction risk');
      recommendations.push('Monitor for ground settlement');
      break;
    case 'soil':
      recommendations.push('Soil terrain - Standard earthquake response');
      break;
    case 'rock':
      recommendations.push('Rocky terrain - Lower liquefaction risk');
      recommendations.push('More stable ground conditions');
      break;
  }

  // Building age recommendations
  if (input.building_age && input.building_age > 50) {
    recommendations.push('Older buildings - Higher collapse risk');
    recommendations.push('Prioritize evacuation of pre-1970s buildings');
  }

  // Infrastructure quality recommendations
  switch (input.infrastructure_quality) {
    case 'poor':
      recommendations.push('Poor infrastructure - High damage risk');
      recommendations.push('Expect widespread utility failures');
      break;
    case 'fair':
      recommendations.push('Fair infrastructure - Moderate damage risk');
      recommendations.push('Prepare for some utility disruptions');
      break;
    case 'good':
      recommendations.push('Good infrastructure - Lower damage risk');
      recommendations.push('Minimal utility disruptions expected');
      break;
    case 'excellent':
      recommendations.push('Excellent infrastructure - Minimal damage risk');
      recommendations.push('Infrastructure should remain functional');
      break;
  }

  // Damage level recommendations
  switch (analysis.estimated_damage_level) {
    case 'catastrophic':
      recommendations.push('CATASTROPHIC DAMAGE - Full emergency response required');
      recommendations.push('International aid may be needed');
      break;
    case 'severe':
      recommendations.push('SEVERE DAMAGE - Major emergency response required');
      recommendations.push('Regional aid and resources needed');
      break;
    case 'moderate':
      recommendations.push('MODERATE DAMAGE - Standard emergency response');
      recommendations.push('Local resources should be sufficient');
      break;
    case 'minimal':
      recommendations.push('MINIMAL DAMAGE - Limited emergency response needed');
      recommendations.push('Focus on safety inspections');
      break;
  }

  // Safe zone recommendations
  if (analysis.nearest_safe_zones && analysis.nearest_safe_zones.length > 0) {
    recommendations.push(`Evacuate to nearest safe zones: ${analysis.nearest_safe_zones.length} identified`);
    recommendations.push('Use designated evacuation routes');
  } else {
    recommendations.push('No safe zones identified - Create temporary safe areas');
    recommendations.push('Use open spaces away from buildings');
  }

  return recommendations;
}
