import { NextRequest, NextResponse } from 'next/server';
import { listAllSOS } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orgId = searchParams.get('orgId');
    const status = searchParams.get('status');
    
    let sosRequests = await listAllSOS();
    
    // Filter by organization if provided
    if (orgId) {
      // For now, we'll return all requests since we need to implement proper filtering
      // In a real implementation, you'd join with sos_claims table
      console.log('Filtering by orgId:', orgId);
    }
    
    // Filter by status if provided
    if (status) {
      sosRequests = sosRequests.filter(req => req.status === status);
    }
    
    return NextResponse.json({ 
      success: true, 
      data: sosRequests 
    });
  } catch (error) {
    console.error('Error fetching all SOS requests:', error);
    return NextResponse.json({ 
      success: false, 
      error: 'Failed to fetch SOS requests' 
    }, { status: 500 });
  }
}
