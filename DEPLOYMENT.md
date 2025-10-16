# Deployment Guide

## 🚀 Quick Deployment to Vercel

### Prerequisites

1. **GitHub Account**: For repository hosting
2. **Vercel Account**: For deployment platform
3. **Supabase Account**: For database backend
4. **Google Maps Account**: For mapping services

### Step 1: Repository Setup

1. Create a new GitHub repository
2. Push your code to the repository:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Multi-Hazard Evacuation MVP"
   git branch -M main
   git remote add origin <your-repository-url>
   git push -u origin main
   ```

### Step 2: Supabase Setup

1. **Create Supabase Project**
   - Go to [supabase.com/dashboard](https://supabase.com/dashboard)
   - Click "New Project"
   - Choose organization and enter project details
   - Note down the project URL and anon key

2. **Enable PostGIS Extension**
   - Go to SQL Editor in Supabase dashboard
   - Run: `CREATE EXTENSION IF NOT EXISTS postgis;`

3. **Seed Database**
   - Copy contents of `scripts/seed-database.sql`
   - Paste and run in Supabase SQL Editor
   - Verify tables are created: `road_segments`, `safe_locations`, `hazard_scenarios`

### Step 3: Google Maps Setup

1. **Create Google Maps Account**
   - Go to [Google Cloud Console](https://console.cloud.google.com/)
   - Create a new project or select existing
   - Enable Maps JavaScript API
   - Go to APIs & Services → Credentials

2. **Create API Key**
   - Click "Create Credentials" → API Key
   - Restrict the key to your domain
   - Copy the API key

### Step 4: Vercel Deployment

1. **Connect Repository**
   - Go to [vercel.com/dashboard](https://vercel.com/dashboard)
   - Click "Import Project"
   - Connect your GitHub repository
   - Choose the repository with your code

2. **Configure Environment Variables**
   - In Vercel project settings, go to "Environment Variables"
   - Add the following variables:
     ```
     NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your_google_maps_api_key_here
     SUPABASE_URL=https://your-project.supabase.co
     SUPABASE_ANON_KEY=your_supabase_anon_key_here
     ```

3. **Deploy**
   - Click "Deploy" button
   - Wait for build to complete
   - Your app will be available at `https://your-project.vercel.app`

### Step 5: Verify Deployment

1. **Test Application**
   - Open your deployed URL
   - Check if map loads correctly
   - Test scenario selection
   - Verify route calculation

2. **Check Performance**
   - Open browser dev tools
   - Monitor network requests
   - Verify API responses
   - Test route recalculation speed

## 🐳 Docker Deployment (Alternative)

### Local Docker Setup

```bash
# Build Docker image
docker build -t multi-hazard-evacuation .

# Run container
docker run -p 3000:3000 \
  -e NEXT_PUBLIC_MAPBOX_TOKEN=your_token \
  -e SUPABASE_URL=your_url \
  -e SUPABASE_ANON_KEY=your_key \
  multi-hazard-evacuation
```

### Production Docker Deployment

1. **Docker Hub Setup**
   ```bash
   # Tag and push to Docker Hub
   docker tag multi-hazard-evacuation your-username/multi-hazard-evacuation
   docker push your-username/multi-hazard-evacuation
   ```

2. **Deploy to Cloud Provider**
   - AWS ECS, Google Cloud Run, or Azure Container Instances
   - Use the Docker image from Docker Hub
   - Configure environment variables

## 🔧 Environment Configuration

### Required Environment Variables

```bash
# Mapbox Configuration
NEXT_PUBLIC_MAPBOX_TOKEN=pk.your_mapbox_token_here

# Supabase Configuration  
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_supabase_anon_key_here

# Optional: Custom domain
NEXT_PUBLIC_APP_URL=https://your-domain.com
```

### Environment-Specific Settings

#### Development
```bash
# .env.local
NODE_ENV=development
NEXT_PUBLIC_MAPBOX_TOKEN=pk.development_token
SUPABASE_URL=https://dev-project.supabase.co
SUPABASE_ANON_KEY=dev_anon_key
```

#### Production
```bash
# Vercel Environment Variables
NODE_ENV=production
NEXT_PUBLIC_MAPBOX_TOKEN=pk.production_token
SUPABASE_URL=https://prod-project.supabase.co
SUPABASE_ANON_KEY=prod_anon_key
```

## 📊 Performance Optimization

### Vercel Configuration

```json
// vercel.json
{
  "functions": {
    "app/api/route-optimization/route.ts": {
      "maxDuration": 10
    }
  },
  "regions": ["iad1"],
  "framework": "nextjs"
}
```

### Supabase Optimization

1. **Database Indexes**
   ```sql
   CREATE INDEX idx_road_segments_geom ON road_segments USING GIST(geometry);
   CREATE INDEX idx_road_segments_type ON road_segments(road_type);
   ```

2. **Connection Pooling**
   - Use Supabase connection pooling
   - Configure connection limits
   - Monitor connection usage

### Google Maps Optimization

1. **Token Scoping**
   - Create scoped tokens for production
   - Limit token permissions
   - Monitor usage quotas

2. **Caching Strategy**
   - Enable browser caching
   - Use CDN for static assets
   - Optimize map tile requests

## 🔍 Monitoring & Debugging

### Vercel Analytics

1. **Enable Vercel Analytics**
   - Go to project settings
   - Enable "Analytics"
   - Monitor performance metrics

2. **Function Logs**
   - Check Vercel function logs
   - Monitor API response times
   - Debug performance issues

### Supabase Monitoring

1. **Database Metrics**
   - Monitor query performance
   - Check connection usage
   - Review error logs

2. **API Monitoring**
   - Track API response times
   - Monitor error rates
   - Check authentication issues

### Application Monitoring

```typescript
// Add performance tracking
const startTime = performance.now();
// ... algorithm execution ...
const endTime = performance.now();
console.log(`Route calculation took ${endTime - startTime} milliseconds`);
```

## 🚨 Troubleshooting

### Common Issues

#### Map Not Loading
- Check Google Maps API key validity
- Verify token permissions
- Check browser console for errors

#### Database Connection Issues
- Verify Supabase URL and key
- Check PostGIS extension is enabled
- Verify RLS policies are correct

#### API Route Errors
- Check Vercel function logs
- Verify environment variables
- Test API endpoints manually

#### Performance Issues
- Monitor function execution time
- Check database query performance
- Optimize algorithm implementation

### Debug Mode

```typescript
// Enable debug logging
const DEBUG = process.env.NODE_ENV === 'development';
if (DEBUG) {
  console.log('Debug info:', {
    scenario: selectedScenario,
    origin,
    destination,
    calculationTime: performance.now() - startTime
  });
}
```

## 🔄 CI/CD Pipeline

### GitHub Actions (Optional)

```yaml
# .github/workflows/deploy.yml
name: Deploy to Vercel
on:
  push:
    branches: [main]
jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      - run: npm ci
      - run: npm run build
      - run: npm run test
```

## 📈 Scaling Considerations

### Horizontal Scaling
- Vercel automatically scales serverless functions
- Supabase handles database scaling
- Google Maps CDN provides global distribution

### Vertical Scaling
- Optimize algorithm performance
- Use efficient data structures
- Implement caching strategies

### Cost Optimization
- Monitor Vercel usage
- Optimize Supabase queries
- Use Google Maps efficiently

## 🔐 Security Best Practices

### Environment Variables
- Never commit secrets to repository
- Use Vercel environment variables
- Rotate keys regularly

### Database Security
- Enable RLS policies
- Use least privilege access
- Monitor database access

### API Security
- Validate all inputs
- Implement rate limiting
- Use HTTPS only

## 📞 Support

### Getting Help
1. Check this deployment guide
2. Review README.md
3. Check GitHub issues
4. Contact support team

### Useful Links
- [Vercel Documentation](https://vercel.com/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [Google Maps Documentation](https://developers.google.com/maps)
- [Next.js Documentation](https://nextjs.org/docs)
