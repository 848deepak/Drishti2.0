#!/bin/bash

# Multi-Hazard Evacuation MVP Setup Script
echo "🚀 Setting up Multi-Hazard Evacuation Optimization MVP..."

# Check if Node.js is installed
if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+ first."
    exit 1
fi

# Check Node.js version
NODE_VERSION=$(node -v | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Node.js version 18+ is required. Current version: $(node -v)"
    exit 1
fi

echo "✅ Node.js $(node -v) detected"

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Create .env.local if it doesn't exist
if [ ! -f .env.local ]; then
    echo "📝 Creating .env.local file..."
    cp env.example .env.local
    echo "⚠️  Please update .env.local with your actual API keys:"
    echo "   - NEXT_PUBLIC_MAPBOX_TOKEN"
    echo "   - SUPABASE_URL"
    echo "   - SUPABASE_ANON_KEY"
fi

# Check if .env.local has placeholder values
if grep -q "your_mapbox_token_here" .env.local; then
    echo "⚠️  Please update .env.local with your actual API keys before running the application."
fi

echo ""
echo "🎯 Next Steps:"
echo "1. Get a Mapbox token from https://account.mapbox.com/access-tokens/"
echo "2. Create a Supabase project at https://supabase.com/dashboard"
echo "3. Enable PostGIS extension in Supabase SQL Editor"
echo "4. Run the seed script from scripts/seed-database.sql"
echo "5. Update .env.local with your API keys"
echo "6. Run 'npm run dev' to start the development server"
echo ""
echo "📚 Documentation:"
echo "- README.md for detailed setup instructions"
echo "- ARCHITECTURE.md for technical details"
echo ""
echo "✨ Setup complete! Happy coding!"
