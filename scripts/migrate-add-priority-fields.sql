-- Migration script to add priority and confidence fields to existing sos_requests table
-- Run this in Supabase SQL Editor if you have an existing database

-- Add priority column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'sos_requests' AND column_name = 'priority') THEN
        ALTER TABLE sos_requests 
        ADD COLUMN priority text NOT NULL DEFAULT 'medium' 
        CHECK (priority IN ('low','medium','high','critical'));
    END IF;
END $$;

-- Add confidence column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'sos_requests' AND column_name = 'confidence') THEN
        ALTER TABLE sos_requests 
        ADD COLUMN confidence float NOT NULL DEFAULT 0.5 
        CHECK (confidence >= 0 AND confidence <= 1);
    END IF;
END $$;

-- Add photo_url column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'sos_requests' AND column_name = 'photo_url') THEN
        ALTER TABLE sos_requests 
        ADD COLUMN photo_url text;
    END IF;
END $$;

-- Add voice_note_url column if it doesn't exist
DO $$ 
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns 
                   WHERE table_name = 'sos_requests' AND column_name = 'voice_note_url') THEN
        ALTER TABLE sos_requests 
        ADD COLUMN voice_note_url text;
    END IF;
END $$;

-- Update existing records to have default values
UPDATE sos_requests 
SET 
    priority = 'medium',
    confidence = 0.5
WHERE priority IS NULL OR confidence IS NULL;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_sos_requests_priority ON sos_requests(priority);
CREATE INDEX IF NOT EXISTS idx_sos_requests_confidence ON sos_requests(confidence);

-- Verify the changes
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns 
WHERE table_name = 'sos_requests' 
AND column_name IN ('priority', 'confidence', 'photo_url', 'voice_note_url')
ORDER BY column_name;
