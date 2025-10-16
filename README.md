# Drishti 2.0 - AI-Driven Multi-Hazard Evacuation Optimization System

A real-time evacuation route optimization system for multi-hazard scenarios using AI and dynamic routing algorithms. Drishti 2.0 demonstrates sub-1-second route recalculation capabilities using the Dynamic Real-Time Capacity Constrained Routing (DRTCCR) algorithm.

## 🚀 Key Features

- **Sub-1-Second Recalculation**: Optimized graph algorithm with in-memory caching
- **Multi-Hazard Visualization**: Layered Google Maps rendering with dynamic hazard zones
- **Real-Time Route Optimization**: DRTCCR algorithm with capacity constraints
- **Interactive Demo**: Automated scenario simulation with performance metrics
- **Serverless Architecture**: Vercel deployment with Supabase PostGIS backend

## 🏗️ Architecture

```
User → Next.js Frontend (Google Maps JS API)
       ↓
Next.js API Routes (Serverless Functions)
       ↓
Supabase PostGIS (Road Network) + DRTCCR Algorithm
       ↓
Real-time Route Visualization (<1s recalculation)
```

## 🛠️ Tech Stack

- **Frontend**: Next.js 14+ (App Router) + TypeScript + Tailwind CSS
- **Mapping**: Google Maps JavaScript API (professional-grade performance)
- **Backend**: Next.js API Routes (serverless functions)
- **Database**: Supabase (PostgreSQL + PostGIS extension)
- **Routing Engine**: Graphology (TypeScript graph library)
- **State Management**: Zustand
- **Deployment**: Vercel + Supabase Cloud

## 📋 Prerequisites

- Node.js 18+ 
- npm or yarn
- Supabase account
- Google Maps account

## 🚀 Quick Start

### 1. Clone and Install

```bash
git clone <repository-url>
cd multi-hazard-evacuation-mvp
npm install
```

### 2. Environment Setup

Create `.env.local` file:

```env
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
SUPABASE_URL=your_supabase_url_here
SUPABASE_ANON_KEY=your_supabase_anon_key_here
```

### 3. Database Setup

1. Create a new Supabase project
2. Enable PostGIS extension in Supabase SQL Editor:
   ```sql
   CREATE EXTENSION IF NOT EXISTS postgis;
   ```
3. Run the seed script from `scripts/seed-database.sql` in Supabase SQL Editor
4. This will create:
   - Road network with 30+ segments
   - 5 safe locations (shelters/hospitals)
   - 2 pre-loaded hazard scenarios

### 4. Development

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

## 🎯 Demo Usage

### Automated Demo
1. Click "Start Demo" button
2. Watch the system automatically:
   - Load "Flood & Fire Scenario Alpha"
   - Set origin and destination points
   - Calculate optimal Route A
   - Simulate bridge collapse
   - Recalculate Route B in <1 second

### Manual Demo
1. **Select Scenario**: Choose from available hazard scenarios
2. **Set Points**: Click on map to select origin (blue) and destination (red)
3. **Calculate Route**: Click "Calculate Optimal Route" to see DRTCCR algorithm in action
4. **Simulate Disruption**: Click "Simulate Disruption" to see real-time recalculation

## 📊 Performance Metrics

The system tracks key performance indicators:

- **Time Saved vs Static Route**: Efficiency gains from dynamic routing
- **Total Evacuees Served**: Capacity optimization
- **Risk Reduction**: Hazard avoidance percentage
- **Recalculation Time**: Target <1 second for route updates

## 🔧 API Endpoints

### GET `/api/scenarios`
Fetch available hazard scenarios

### POST `/api/hazard-simulation`
Get dynamic link statuses for a scenario
```json
{
  "scenarioId": "1"
}
```

### POST `/api/route-optimization`
Calculate optimal evacuation route
```json
{
  "origin": [-74.0, 40.7],
  "destination": [-73.99, 40.72],
  "scenarioId": "1"
}
```

## 🏗️ Project Structure

```
├── app/
│   ├── api/                 # Next.js API routes
│   ├── globals.css          # Global styles
│   ├── layout.tsx           # Root layout
│   └── page.tsx             # Main dashboard
├── components/
│   ├── MapVisualization.tsx # Google Maps JS API integration
│   ├── ControlPanel.tsx    # User interface controls
│   ├── KPIDashboard.tsx    # Performance metrics
│   └── DemoRunner.tsx       # Automated demo
├── lib/
│   ├── supabase.ts         # Database client
│   └── drtccr.ts           # DRTCCR algorithm
├── store/
│   └── useMapStore.ts      # Zustand state management
├── types/
│   └── index.ts            # TypeScript definitions
└── scripts/
    └── seed-database.sql   # Database seed data
```

## 🚀 Deployment

### Vercel Deployment

1. **Connect Repository**: Link your GitHub repository to Vercel
2. **Environment Variables**: Add in Vercel dashboard:
   - `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
3. **Deploy**: Automatic deployment on push to main branch

### Docker Deployment (Optional)

```bash
docker build -t multi-hazard-evacuation .
docker run -p 3000:3000 multi-hazard-evacuation
```

## 🧪 Testing

### Performance Testing
```bash
# Test route calculation performance
npm run test:performance

# Load testing with Artillery
npm run test:load
```

### Functional Testing
- Verify route avoids blocked segments
- Confirm route prefers lower-weight paths
- Validate KPI calculations

## 📈 Key Innovations

1. **Sub-1-Second Recalculation**: Optimized graph algorithm with in-memory caching
2. **Multi-Hazard Integration**: Simultaneous flood and fire zone modeling
3. **Serverless Scalability**: Vercel edge functions + Supabase connection pooling
4. **Privacy-by-Design**: No user location persistence, stateless API
5. **MLOps-Ready**: Docker containerization for future model deployment

## 🔮 Future Enhancements

- Real-time sensor integration via Supabase Realtime
- Socio-demographic vulnerability weighting
- Choquet Fuzzy Integral for hazard interaction modeling
- NDMIS API integration
- Agent-based modeling (ABM) simulation layer

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License - see the LICENSE file for details.

## 🆘 Support

For questions or issues:
1. Check the documentation
2. Review existing issues
3. Create a new issue with detailed description

## 🙏 Acknowledgments

- Google Maps for mapping services
- Supabase for database infrastructure
- Vercel for deployment platform
- Research papers on dynamic routing algorithms
