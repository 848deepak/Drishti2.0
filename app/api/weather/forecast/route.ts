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

    const forecast = await weatherService.getWeatherForecast(lat, lng);

    // Analyze forecast for emergency planning
    const emergencyPlanning = analyzeForecastForEmergencyPlanning(forecast);

    return NextResponse.json({
      success: true,
      data: {
        forecast,
        emergency_planning: emergencyPlanning,
        timestamp: new Date().toISOString()
      }
    });

  } catch (error) {
    console.error('Weather forecast error:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to fetch weather forecast' },
      { status: 500 }
    );
  }
}

function analyzeForecastForEmergencyPlanning(forecast: any): {
  risk_assessment: {
    overall_risk: 'low' | 'medium' | 'high' | 'critical';
    primary_concerns: string[];
    time_periods: Array<{
      start_time: string;
      end_time: string;
      risk_level: 'low' | 'medium' | 'high' | 'critical';
      concerns: string[];
    }>;
  };
  recommendations: string[];
  preparedness_level: 'normal' | 'elevated' | 'high' | 'critical';
} {
  const concerns: string[] = [];
  const timePeriods: any[] = [];
  let maxRiskLevel = 'low' as 'low' | 'medium' | 'high' | 'critical';

  // Analyze current conditions
  const current = forecast.current;
  if (current.precipitation > 10) {
    concerns.push('Heavy rainfall - Flood risk');
    maxRiskLevel = 'high';
  } else if (current.precipitation > 5) {
    concerns.push('Moderate rainfall - Monitor flood conditions');
    maxRiskLevel = 'medium';
  }

  if (current.wind_speed > 20) {
    concerns.push('Strong winds - Fire spread risk');
    maxRiskLevel = maxRiskLevel === 'low' ? 'medium' : maxRiskLevel;
  }

  if (current.temperature > 40) {
    concerns.push('Extreme heat - Fire risk');
    maxRiskLevel = maxRiskLevel === 'low' ? 'medium' : maxRiskLevel;
  }

  if (current.visibility < 1000) {
    concerns.push('Poor visibility - Response challenges');
    maxRiskLevel = maxRiskLevel === 'low' ? 'medium' : maxRiskLevel;
  }

  // Analyze hourly forecast
  forecast.hourly.slice(0, 24).forEach((hour: any, index: number) => {
    const hourConcerns: string[] = [];
    let hourRiskLevel: 'low' | 'medium' | 'high' | 'critical' = 'low';

    if (hour.precipitation > 15) {
      hourConcerns.push('Heavy rainfall');
      hourRiskLevel = 'critical';
    } else if (hour.precipitation > 8) {
      hourConcerns.push('Moderate rainfall');
      hourRiskLevel = 'high';
    } else if (hour.precipitation > 3) {
      hourConcerns.push('Light rainfall');
      hourRiskLevel = 'medium';
    }

    if (hour.wind_speed > 25) {
      hourConcerns.push('Very strong winds');
      hourRiskLevel = hourRiskLevel === 'low' ? 'high' : 'critical';
    } else if (hour.wind_speed > 15) {
      hourConcerns.push('Strong winds');
      hourRiskLevel = hourRiskLevel === 'low' ? 'medium' : hourRiskLevel;
    }

    if (hour.temperature > 45) {
      hourConcerns.push('Extreme heat');
      hourRiskLevel = hourRiskLevel === 'low' ? 'high' : 'critical';
    } else if (hour.temperature > 35) {
      hourConcerns.push('High temperature');
      hourRiskLevel = hourRiskLevel === 'low' ? 'medium' : hourRiskLevel;
    }

    if (hourConcerns.length > 0) {
      const startTime = new Date(hour.timestamp);
      const endTime = new Date(startTime.getTime() + 60 * 60 * 1000); // 1 hour later

      timePeriods.push({
        start_time: startTime.toISOString(),
        end_time: endTime.toISOString(),
        risk_level: hourRiskLevel,
        concerns: hourConcerns
      });

      // Update overall risk level
      if (hourRiskLevel === 'critical') {
        maxRiskLevel = 'critical';
      } else if (hourRiskLevel === 'high' && maxRiskLevel !== 'critical') {
        maxRiskLevel = 'high';
      } else if (hourRiskLevel === 'medium' && maxRiskLevel === 'low') {
        maxRiskLevel = 'medium';
      }
    }
  });

  // Analyze daily forecast
  forecast.daily.forEach((day: any) => {
    if (day.precipitation_probability > 0.8) {
      concerns.push(`High precipitation probability on ${day.date}`);
    }
  });

  // Generate recommendations
  const recommendations: string[] = [];
  
  if (maxRiskLevel === 'critical') {
    recommendations.push('CRITICAL WEATHER CONDITIONS - Activate emergency protocols');
    recommendations.push('Deploy additional emergency resources');
    recommendations.push('Issue public warnings and evacuation orders if necessary');
  } else if (maxRiskLevel === 'high') {
    recommendations.push('HIGH RISK CONDITIONS - Prepare emergency response');
    recommendations.push('Monitor conditions closely and be ready to respond');
    recommendations.push('Alert emergency services of potential hazards');
  } else if (maxRiskLevel === 'medium') {
    recommendations.push('MODERATE RISK CONDITIONS - Enhanced monitoring');
    recommendations.push('Prepare for potential emergency response');
    recommendations.push('Review emergency procedures and resource availability');
  } else {
    recommendations.push('LOW RISK CONDITIONS - Normal operations');
    recommendations.push('Continue standard monitoring and preparedness');
  }

  // Weather-specific recommendations
  if (concerns.some(c => c.includes('rainfall'))) {
    recommendations.push('Monitor drainage systems and flood-prone areas');
    recommendations.push('Prepare flood response equipment and personnel');
  }

  if (concerns.some(c => c.includes('wind'))) {
    recommendations.push('Secure loose objects and prepare for wind damage');
    recommendations.push('Monitor fire risk in dry conditions');
  }

  if (concerns.some(c => c.includes('heat'))) {
    recommendations.push('Monitor fire risk and heat-related emergencies');
    recommendations.push('Ensure adequate hydration for emergency personnel');
  }

  if (concerns.some(c => c.includes('visibility'))) {
    recommendations.push('Prepare for reduced visibility operations');
    recommendations.push('Ensure GPS and communication equipment is ready');
  }

  // Determine preparedness level
  let preparednessLevel: 'normal' | 'elevated' | 'high' | 'critical' = 'normal';
  if (maxRiskLevel === 'critical') {
    preparednessLevel = 'critical';
  } else if (maxRiskLevel === 'high') {
    preparednessLevel = 'high';
  } else if (maxRiskLevel === 'medium') {
    preparednessLevel = 'elevated';
  }

  return {
    risk_assessment: {
      overall_risk: maxRiskLevel,
      primary_concerns: concerns,
      time_periods: timePeriods
    },
    recommendations,
    preparedness_level: preparednessLevel
  };
}
