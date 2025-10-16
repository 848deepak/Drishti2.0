import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Feature, FeatureCollection } from 'geojson';

let supabase: SupabaseClient | null = null;
let browserSupabase: SupabaseClient | null = null;

function isSupabaseConfigured(): boolean {
  const supabaseUrl = (process.env.SUPABASE_URL as string) || '';
  const supabaseAnonKey = (process.env.SUPABASE_ANON_KEY as string) || '';
  return /^https?:\/\//.test(supabaseUrl) && !!supabaseAnonKey;
}

export function getSupabase(): SupabaseClient {
  if (!supabase) {
    const supabaseUrl = process.env.SUPABASE_URL as string;
    // Use service role key for server-side operations to bypass RLS
    const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY as string || process.env.SUPABASE_ANON_KEY as string;

    if (!isSupabaseConfigured()) {
      throw new Error('Supabase URL is missing or invalid.');
    }

    supabase = createClient(supabaseUrl, supabaseKey);
  }
  return supabase;
}

// Client-side Supabase (for realtime subscriptions in the browser)
export function getBrowserSupabase(): SupabaseClient {
  if (!browserSupabase) {
    const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL as string) || (process.env.SUPABASE_URL as string);
    const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as string) || (process.env.SUPABASE_ANON_KEY as string);
    if (!/^https?:\/\//.test(supabaseUrl) || !supabaseAnonKey) {
      console.warn('Supabase URL is missing or invalid for browser client. Using mock client.');
      // Create a mock client that won't crash the build
      browserSupabase = createClient('https://mock.supabase.co', 'mock-key');
    } else {
      browserSupabase = createClient(supabaseUrl, supabaseAnonKey);
    }
  }
  return browserSupabase;
}

// ---------- Demo fallback data (Chandigarh) ----------
function demoRoadSegments() {
  return [
    {
      id: 1,
      segment_name: 'Sec-17 Road',
      geometry: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [76.773, 30.741],
            [76.785, 30.742]
          ]
        },
        properties: {}
      } as Feature,
      base_capacity: 100,
      base_travel_time: 5,
      road_type: 'arterial',
      start_node: 'n1',
      end_node: 'n2'
    },
    {
      id: 2,
      segment_name: 'Jan Marg',
      geometry: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [76.785, 30.742],
            [76.798, 30.746]
          ]
        },
        properties: {}
      } as Feature,
      base_capacity: 120,
      base_travel_time: 4,
      road_type: 'arterial',
      start_node: 'n2',
      end_node: 'n3'
    },
    {
      id: 3,
      segment_name: 'Madhya Marg',
      geometry: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [76.773, 30.741],
            [76.768, 30.751]
          ]
        },
        properties: {}
      } as Feature,
      base_capacity: 80,
      base_travel_time: 6,
      road_type: 'local',
      start_node: 'n1',
      end_node: 'n4'
    }
  ];
}

function demoSafeLocations() {
  return [
    {
      id: 1,
      name: 'Sector 17 Shelter',
      location: {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [76.785, 30.742] },
        properties: {}
      } as Feature,
      type: 'shelter',
      capacity: 400
    },
    {
      id: 2,
      name: 'GMCH Hospital',
      location: {
        type: 'Feature',
        geometry: { type: 'Point', coordinates: [76.79, 30.74] },
        properties: {}
      } as Feature,
      type: 'hospital',
      capacity: 300
    }
  ];
}

function demoHazardScenarios() {
  return [
    {
      id: 1,
      name: 'Flood & Fire Scenario Alpha (Demo)',
      description: 'Demo scenario for Chandigarh region.',
      affected_segments: {
        '2': { status: 'congested', multiplier: 2.5, hazard_type: 'fire' }
      },
      hazard_zones: {
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'Polygon',
              coordinates: [[
                [76.77, 30.737], [76.80, 30.737], [76.80, 30.748], [76.77, 30.748], [76.77, 30.737]
              ]]
            },
            properties: { hazard_type: 'flood', intensity: 'medium' }
          }
        ]
      } as FeatureCollection
    }
  ];
}

// -------------- Database helper functions --------------
export const getRoadSegments = async () => {
  if (!isSupabaseConfigured()) {
    console.warn('[Supabase] Using demo road segments (env not configured)');
    return demoRoadSegments();
  }
  try {
    const { data, error } = await getSupabase()
      .from('road_segments')
      .select('*');
    if (error) {
      console.warn('[Supabase] Error loading road segments, using demo data:', error.message);
      return demoRoadSegments();
    }
    return data;
  } catch (error) {
    console.warn('[Supabase] Exception loading road segments, using demo data:', error);
    return demoRoadSegments();
  }
};

export const getSafeLocations = async () => {
  if (!isSupabaseConfigured()) {
    console.warn('[Supabase] Using demo safe locations (env not configured)');
    return demoSafeLocations();
  }
  try {
    const { data, error } = await getSupabase()
      .from('safe_locations')
      .select('*');
    if (error) {
      console.warn('[Supabase] Error loading safe locations, using demo data:', error.message);
      return demoSafeLocations();
    }
    return data;
  } catch (error) {
    console.warn('[Supabase] Exception loading safe locations, using demo data:', error);
    return demoSafeLocations();
  }
};

export const getHazardScenarios = async () => {
  if (!isSupabaseConfigured()) {
    console.warn('[Supabase] Using demo hazard scenarios (env not configured)');
    return demoHazardScenarios();
  }
  try {
    const { data, error } = await getSupabase()
      .from('hazard_scenarios')
      .select('*');
    if (error) {
      console.warn('[Supabase] Error loading hazard scenarios, using demo data:', error.message);
      return demoHazardScenarios();
    }
    return data;
  } catch (error) {
    console.warn('[Supabase] Exception loading hazard scenarios, using demo data:', error);
    return demoHazardScenarios();
  }
};

export const getHazardScenario = async (id: string) => {
  if (!isSupabaseConfigured()) {
    const demo = demoHazardScenarios();
    return demo.find((s) => s.id.toString() === id) || demo[0];
  }
  try {
    const { data, error } = await getSupabase()
      .from('hazard_scenarios')
      .select('*')
      .eq('id', id)
      .single();
    if (error) {
      console.warn('[Supabase] Error loading hazard scenario, using demo data:', error.message);
      const demo = demoHazardScenarios();
      return demo.find((s) => s.id.toString() === id) || demo[0];
    }
    return data;
  } catch (error) {
    console.warn('[Supabase] Exception loading hazard scenario, using demo data:', error);
    const demo = demoHazardScenarios();
    return demo.find((s) => s.id.toString() === id) || demo[0];
  }
};

// -------------- SOS helper functions --------------
export type EmergencyType = 'medical' | 'fire' | 'police' | 'rescue' | 'other';

export const createSOSRequest = async (params: {
  userId?: string | null;
  name?: string | null;
  phone?: string | null;
  emergencyType: EmergencyType;
  message?: string | null;
  location: { lng: number; lat: number };
  priority?: 'low' | 'medium' | 'high' | 'critical';
  confidence?: number;
  photoUrl?: string | null;
  voiceNoteUrl?: string | null;
}) => {
  if (!isSupabaseConfigured()) {
    const fakeId = '00000000-0000-0000-0000-000000000000';
    return { id: fakeId };
  }
  const { data, error } = await getSupabase()
    .from('sos_requests')
    .insert({
      user_id: params.userId ?? null,
      name: params.name ?? null,
      phone: params.phone ?? null,
      emergency_type: params.emergencyType,
      message: params.message ?? null,
      location: `SRID=4326;POINT(${params.location.lng} ${params.location.lat})`,
      status: 'open',
      priority: params.priority ?? 'medium',
      confidence: params.confidence ?? 0.5,
      photo_url: params.photoUrl ?? null,
      voice_note_url: params.voiceNoteUrl ?? null
    })
    .select('id')
    .single();
  if (error) throw error;
  return data;
};

export const findNearbyResponders = async (params: {
  lng: number;
  lat: number;
  radiusM?: number;
  orgType?: 'police' | 'fire' | 'hospital' | 'ngo' | null;
}) => {
  if (!isSupabaseConfigured()) return [] as any[];
  const { data, error } = await getSupabase().rpc('nearby_responders', {
    p_lon: params.lng,
    p_lat: params.lat,
    p_radius_m: params.radiusM ?? 20000,
    p_type: params.orgType ?? null
  });
  if (error) throw error;
  return data as Array<{ id: string; name: string; org_type: string; phone: string | null; email: string | null; distance_m: number; lng: number; lat: number }>;
};

export const insertNotifications = async (sosId: string, orgs: Array<{ id: string; distance_m: number }>) => {
  if (!isSupabaseConfigured()) return;
  if (!orgs.length) return;
  const rows = orgs.map(o => ({ sos_id: sosId, org_id: o.id, distance_m: o.distance_m }));
  const { error } = await getSupabase().from('sos_notifications').insert(rows);
  if (error && error.code !== '23505') { // ignore unique violations
    throw error;
  }
};

export const claimSOS = async (sosId: string, orgId: string) => {
  if (!isSupabaseConfigured()) return { success: true };
  
  // Check if orgId is a valid UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  
  if (uuidRegex.test(orgId)) {
    // If it's a UUID, proceed with normal database operations
    const { error: claimErr } = await getSupabase().from('sos_claims').insert({ sos_id: sosId, org_id: orgId });
    if (claimErr && claimErr.code !== '23505') throw claimErr;
    const { error: statusErr } = await getSupabase().from('sos_requests').update({ status: 'claimed' }).eq('id', sosId);
    if (statusErr) throw statusErr;
  } else {
    // If it's not a UUID, just update the status (skip the claim record for demo purposes)
    console.warn('Non-UUID orgId provided, updating SOS status only:', orgId);
    const { error: statusErr } = await getSupabase().from('sos_requests').update({ status: 'claimed' }).eq('id', sosId);
    if (statusErr) throw statusErr;
  }
  
  return { success: true };
};

export const saveSOSRoute = async (params: { sosId: string; orgId: string; routeGeoJSON: any; etaMinutes?: number | null }) => {
  if (!isSupabaseConfigured()) return { success: true };
  
  // Check if orgId is a valid UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  
  if (uuidRegex.test(params.orgId)) {
    // If it's a UUID, proceed with normal database operations
    const { error } = await getSupabase().from('sos_routes').insert({
      sos_id: params.sosId,
      org_id: params.orgId,
      route_geojson: params.routeGeoJSON,
      eta_minutes: params.etaMinutes ?? null
    });
    if (error) throw error;
  } else {
    // If it's not a UUID, skip saving the route for demo purposes
    console.warn('Non-UUID orgId provided, skipping route save:', params.orgId);
  }
  
  return { success: true };
};

export const getSOSStatus = async (sosId: string) => {
  if (!isSupabaseConfigured()) return null;
  const [{ data: req }, { data: claim }, { data: notifications }, { data: routes }] = await Promise.all([
    getSupabase().from('sos_requests').select('*').eq('id', sosId).single(),
    getSupabase().from('sos_claims').select('*').eq('sos_id', sosId).maybeSingle(),
    getSupabase().from('sos_notifications').select('*').eq('sos_id', sosId),
    getSupabase().from('sos_routes').select('*').eq('sos_id', sosId)
  ]);
  return { request: req, claim, notifications, routes };
};

export const getResponderOrg = async (orgId: string) => {
  if (!isSupabaseConfigured()) return null;
  
  // Check if orgId is a valid UUID format
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  
  if (uuidRegex.test(orgId)) {
    // If it's a UUID, query by id
    const { data, error } = await getSupabase().from('responder_orgs').select('*').eq('id', orgId).single();
    if (error) {
      console.warn('Error fetching responder org by UUID:', error.message);
      return null;
    }
    return data as { id: string; name: string; org_type: string; phone: string | null; email: string | null; location: any; service_radius_m: number };
  } else {
    // If it's not a UUID, create a mock responder org for demo purposes
    console.warn('Non-UUID orgId provided, creating mock responder org:', orgId);
    return {
      id: orgId,
      name: orgId.replace(/[-_]/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
      org_type: 'police', // Default type
      phone: null,
      email: null,
      location: null,
      service_radius_m: 10000
    };
  }
};

export type SOSRequestRow = {
  id: string;
  name: string | null;
  phone: string | null;
  emergency_type: EmergencyType;
  message: string | null;
  location: any; // Can be PostGIS geometry string or parsed object
  status: 'open' | 'claimed' | 'resolved' | 'cancelled';
  priority?: string;
  confidence?: number;
  photo_url?: string | null;
  voice_note_url?: string | null;
  created_at: string;
};

export const listOpenSOS = async (): Promise<SOSRequestRow[]> => {
  if (!isSupabaseConfigured()) return [] as any[];
  const { data, error } = await getSupabase()
    .from('sos_requests')
    .select('*')
    .eq('status', 'open')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return data as SOSRequestRow[];
};

export function haversineDistanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const toRad = (x: number) => (x * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
  return R * c;
}

export type ResponderOrgType = 'police' | 'fire' | 'hospital' | 'ngo';

export const listResponderOrgs = async (type?: ResponderOrgType | null) => {
  if (!isSupabaseConfigured()) return [] as any[];
  let query = getSupabase().from('responder_orgs').select('*');
  if (type) query = query.eq('org_type', type);
  const { data, error } = await query.order('name', { ascending: true });
  if (error) throw error;
  return data as Array<{ id: string; name: string; org_type: ResponderOrgType; phone: string | null; email: string | null; service_radius_m: number }>;
};

export const listAllSOS = async () => {
  if (!isSupabaseConfigured()) return [] as any[];
  const { data, error } = await getSupabase().from('sos_requests').select('*').order('created_at', { ascending: false });
  if (error) throw error;
  return data as SOSRequestRow[];
};

export const updateSOSStatus = async (sosId: string, status: 'open' | 'claimed' | 'resolved' | 'cancelled') => {
  if (!isSupabaseConfigured()) return { success: true };
  const { error } = await getSupabase().from('sos_requests').update({ status }).eq('id', sosId);
  if (error) throw error;
  return { success: true };
};
