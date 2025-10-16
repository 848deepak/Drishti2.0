import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const supabase = getSupabase();
    
    // Fetch responder statuses
    const { data: statuses, error: statusError } = await supabase
      .from('responder_status')
      .select('*')
      .order('updated_at', { ascending: false });

    if (statusError) {
      console.error('Error fetching responder statuses:', statusError);
      return NextResponse.json({ 
        success: false, 
        error: 'Failed to fetch responder statuses' 
      }, { status: 500 });
    }

    // Fetch responder organization details
    const { data: orgs, error: orgError } = await supabase
      .from('responder_orgs')
      .select('id, name, org_type');

    if (orgError) {
      console.error('Error fetching responder organizations:', orgError);
      return NextResponse.json({ 
        success: false, 
        error: 'Failed to fetch responder organizations' 
      }, { status: 500 });
    }

    // Combine status and organization data
    const combinedData = statuses?.map(status => {
      const org = orgs?.find(o => o.id === status.org_id);
      return {
        ...status,
        org_name: org?.name || 'Unknown Organization',
        org_type: org?.org_type || 'unknown'
      };
    }) || [];

    return NextResponse.json({ 
      success: true, 
      data: combinedData 
    });
  } catch (error) {
    console.error('Error in responder status API:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'Internal server error' 
    }, { status: 500 });
  }
}
