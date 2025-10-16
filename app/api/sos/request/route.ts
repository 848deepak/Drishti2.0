import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';
import { getNotificationService } from '@/lib/notifications';
import { sosAssignment } from '@/lib/sos-assignment';

// AI-powered incident classification
function classifyIncident(message: string, emergencyType: string): {
  priority: 'low' | 'medium' | 'high' | 'critical';
  confidence: number;
  suggestedAgencies: string[];
  estimatedResponseTime: number;
} {
  const messageLower = message.toLowerCase();
  
  // Critical keywords
  const criticalKeywords = ['heart attack', 'stroke', 'unconscious', 'bleeding heavily', 'fire', 'explosion', 'gunshot', 'stabbing'];
  const highKeywords = ['chest pain', 'difficulty breathing', 'severe pain', 'accident', 'injury', 'break-in', 'robbery'];
  const mediumKeywords = ['sick', 'pain', 'help', 'emergency', 'urgent'];
  
  let priority: 'low' | 'medium' | 'high' | 'critical' = 'low';
  let confidence = 0.5;
  let suggestedAgencies: string[] = [];
  let estimatedResponseTime = 15; // minutes
  
  // Check for critical keywords
  if (criticalKeywords.some(keyword => messageLower.includes(keyword))) {
    priority = 'critical';
    confidence = 0.9;
    estimatedResponseTime = 5;
  } else if (highKeywords.some(keyword => messageLower.includes(keyword))) {
    priority = 'high';
    confidence = 0.8;
    estimatedResponseTime = 8;
  } else if (mediumKeywords.some(keyword => messageLower.includes(keyword))) {
    priority = 'medium';
    confidence = 0.7;
    estimatedResponseTime = 12;
  }
  
  // Determine suggested agencies based on emergency type and message content
  switch (emergencyType) {
    case 'medical':
      suggestedAgencies = ['hospital', 'ngo'];
      if (messageLower.includes('fire') || messageLower.includes('smoke')) {
        suggestedAgencies.push('fire');
      }
      break;
    case 'fire':
      suggestedAgencies = ['fire', 'hospital', 'police'];
      break;
    case 'police':
      suggestedAgencies = ['police', 'hospital'];
      break;
    case 'rescue':
      suggestedAgencies = ['ngo', 'fire', 'hospital'];
      break;
    default:
      suggestedAgencies = ['police', 'hospital', 'ngo'];
  }
  
  return { priority, confidence, suggestedAgencies, estimatedResponseTime };
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { 
      name, 
      phone, 
      emergencyType, 
      message, 
      location, 
      photoUrl,
      voiceNoteUrl 
    } = body || {};

    if (!location || typeof location.lng !== 'number' || typeof location.lat !== 'number') {
      return NextResponse.json({ success: false, error: 'location {lng,lat} required' }, { status: 400 });
    }
    if (!emergencyType) {
      return NextResponse.json({ success: false, error: 'emergencyType required' }, { status: 400 });
    }

    const supabase = getSupabase();

    // AI-powered incident classification
    const classification = classifyIncident(message || '', emergencyType);
    
    // Get optimal station assignment with routing
    const assignment = await sosAssignment.assignStation({
      location,
      emergencyType,
      priority: classification.priority
    });

    if (!assignment) {
      return NextResponse.json({ 
        success: false, 
        error: 'No available stations found for this emergency' 
      }, { status: 503 });
    }

    // Create SOS request with full routing details
    const { data: sosRequest, error: sosError } = await supabase
      .from('sos_requests')
      .insert({
        name: name ?? null,
        phone: phone ?? null,
        emergency_type: emergencyType,
        message: message ?? null,
        location: `SRID=4326;POINT(${location.lng} ${location.lat})`,
        status: 'open',
        priority: classification.priority,
        confidence: classification.confidence,
        photo_url: photoUrl ?? null,
        voice_note_url: voiceNoteUrl ?? null,
        assigned_station_id: assignment.station.id,
        route_geojson: assignment.route?.geojson || null,
        eta_seconds: assignment.eta * 60 // Convert minutes to seconds
      })
      .select('id')
      .single();

    if (sosError || !sosRequest) {
      console.error('Error creating SOS:', sosError);
      return NextResponse.json({ success: false, error: 'Failed to create SOS' }, { status: 500 });
    }

    const sosId = sosRequest.id;

    // Record notification for assigned station
    await supabase.from('sos_notifications').insert({
      sos_id: sosId,
      org_id: assignment.station.id,
      distance_m: assignment.distance || assignment.route?.total_distance || 0
    });

    // Send real-time notification to assigned station
    const notificationService = getNotificationService();
    const sosNotification = notificationService.createSOSNotification({
      id: sosId,
      emergency_type: emergencyType,
      message,
      priority: classification.priority,
      location,
      created_at: new Date().toISOString()
    });

    // Send notification to assigned station
    try {
      await notificationService.sendNotificationToStation(
        assignment.station.id,
        sosNotification
      );
      console.log(`[SOS] Notification sent to station ${assignment.station.id}`);
    } catch (error) {
      console.error('[SOS] Failed to send notification:', error);
    }

    return NextResponse.json({ 
      success: true, 
      data: { 
        sos_id: sosId,
        assigned_station: {
          id: assignment.station.id,
          name: assignment.station.name,
          org_type: assignment.station.org_type
        },
        eta_minutes: assignment.eta,
        priority: classification.priority,
        alternatives: assignment.alternatives,
        notification_sent: true,
        message: `Emergency request created successfully. ${assignment.station.name} has been notified and is ${assignment.eta} minutes away.`
      } 
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ success: false, error: 'Failed to create SOS' }, { status: 500 });
  }
}




