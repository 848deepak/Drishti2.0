import { NextRequest, NextResponse } from 'next/server';

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;
    const type = formData.get('type') as string;

    if (!file) {
      return NextResponse.json({ success: false, error: 'No file provided' }, { status: 400 });
    }

    // Validate file type
    if (type === 'photo') {
      if (!file.type.startsWith('image/')) {
        return NextResponse.json({ success: false, error: 'Invalid image file' }, { status: 400 });
      }
      if (file.size > 10 * 1024 * 1024) { // 10MB limit
        return NextResponse.json({ success: false, error: 'Image too large (max 10MB)' }, { status: 400 });
      }
    } else if (type === 'voice') {
      if (!file.type.startsWith('audio/')) {
        return NextResponse.json({ success: false, error: 'Invalid audio file' }, { status: 400 });
      }
      if (file.size > 5 * 1024 * 1024) { // 5MB limit
        return NextResponse.json({ success: false, error: 'Audio file too large (max 5MB)' }, { status: 400 });
      }
    }

    // For MVP, we'll simulate file upload by returning a mock URL
    // In production, you would upload to a cloud storage service like AWS S3, Cloudinary, etc.
    const mockUrl = `https://mock-storage.example.com/${type}/${Date.now()}-${file.name}`;
    
    // In a real implementation, you would:
    // 1. Upload to cloud storage (AWS S3, Cloudinary, etc.)
    // 2. Get the actual URL
    // 3. Store metadata in database
    
    return NextResponse.json({ 
      success: true, 
      url: mockUrl,
      filename: file.name,
      size: file.size,
      type: file.type
    });

  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ success: false, error: 'Upload failed' }, { status: 500 });
  }
}
