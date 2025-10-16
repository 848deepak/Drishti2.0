import { NextRequest, NextResponse } from 'next/server';
import { getSupabase } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const sosId = searchParams.get('sosId');

    if (!sosId) {
      return NextResponse.json({ success: false, error: 'SOS ID required' }, { status: 400 });
    }

    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('sos_chat_messages')
      .select('*')
      .eq('sos_id', sosId)
      .order('timestamp', { ascending: true });

    if (error) {
      console.error('Error fetching chat messages:', error);
      return NextResponse.json({ success: false, error: 'Failed to fetch messages' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data: data || [] });

  } catch (error) {
    console.error('Chat API error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { sosId, orgId, message, senderName } = body;

    if (!sosId || !message || !senderName) {
      return NextResponse.json({ 
        success: false, 
        error: 'SOS ID, message, and sender name required' 
      }, { status: 400 });
    }

    const supabase = getSupabase();
    const { data, error } = await supabase
      .from('sos_chat_messages')
      .insert({
        sos_id: sosId,
        org_id: orgId || null,
        message,
        sender_name: senderName,
        timestamp: new Date().toISOString()
      })
      .select()
      .single();

    if (error) {
      console.error('Error sending chat message:', error);
      return NextResponse.json({ success: false, error: 'Failed to send message' }, { status: 500 });
    }

    return NextResponse.json({ success: true, data });

  } catch (error) {
    console.error('Chat API error:', error);
    return NextResponse.json({ success: false, error: 'Internal server error' }, { status: 500 });
  }
}
