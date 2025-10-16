import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

// GET - List all stations
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orgType = searchParams.get('org_type');

    const supabase = getSupabase();
    let query = supabase.from('responder_orgs').select('*');

    if (orgType) {
      query = query.eq('org_type', orgType);
    }

    const { data, error } = await query.order('name', { ascending: true });

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { stations: data }
    });

  } catch (error) {
    console.error('List stations error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// POST - Create new station
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, org_type, phone, email, location, service_radius_m, user_id } = body;

    if (!name || !org_type || !location || !location.lat || !location.lng) {
      return NextResponse.json(
        { success: false, error: 'name, org_type, and location are required' },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    const stationData: any = {
      name,
      org_type,
      phone: phone || null,
      email: email || null,
      location: `SRID=4326;POINT(${location.lng} ${location.lat})`,
      service_radius_m: service_radius_m || 10000,
      user_id: user_id || null
    };

    const { data, error } = await supabase
      .from('responder_orgs')
      .insert(stationData)
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { station: data }
    });

  } catch (error) {
    console.error('Create station error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// PUT - Update station
export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();
    const { id, ...updates } = body;

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Station ID is required' },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    // Handle location update
    if (updates.location && updates.location.lat && updates.location.lng) {
      updates.location = `SRID=4326;POINT(${updates.location.lng} ${updates.location.lat})`;
    }

    const { data, error } = await supabase
      .from('responder_orgs')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: { station: data }
    });

  } catch (error) {
    console.error('Update station error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// DELETE - Delete station
export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Station ID is required' },
        { status: 400 }
      );
    }

    const supabase = getSupabase();

    const { error } = await supabase
      .from('responder_orgs')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Station deleted successfully'
    });

  } catch (error) {
    console.error('Delete station error:', error);
    return NextResponse.json(
      { success: false, error: 'Internal server error' },
      { status: 500 }
    );
  }
}


