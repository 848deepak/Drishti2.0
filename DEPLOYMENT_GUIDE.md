# 🚀 AI-Powered Multi-Hazard Emergency Response Platform - Deployment Guide

## 📋 Overview

This guide provides step-by-step instructions for deploying the AI-powered emergency response platform to Vercel with Supabase integration.

## 🏗️ Architecture Overview

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Vercel        │    │   Supabase      │    │   External      │
│   (Frontend +   │◄──►│   (Database +   │◄──►│   APIs          │
│   API Routes)   │    │   Realtime)     │    │   (Weather,     │
│                 │    │                 │    │   OSRM, etc.)   │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

## 🛠️ Prerequisites

### Required Accounts
- [Vercel Account](https://vercel.com) (Free tier available)
- [Supabase Account](https://supabase.com) (Free tier available)
- [OpenWeatherMap Account](https://openweathermap.org) (Free tier available)

### Required Tools
- Node.js 18+ 
- Git
- VS Code or similar IDE

## 📦 Step 1: Supabase Setup

### 1.1 Create Supabase Project

1. Go to [Supabase Dashboard](https://app.supabase.com)
2. Click "New Project"
3. Choose organization and enter project details:
   - **Name**: `emergency-response-platform`
   - **Database Password**: Generate strong password
   - **Region**: Choose closest to your users
4. Click "Create new project"

### 1.2 Configure Database Schema

1. Go to **SQL Editor** in Supabase dashboard
2. Run the enhanced schema script:

```sql
-- Copy and paste the contents of scripts/ai-enhanced-schema.sql
-- This will create all necessary tables, indexes, and functions
```

3. Verify tables are created in **Table Editor**

### 1.3 Enable Realtime

1. Go to **Database** → **Replication**
2. Enable replication for these tables:
   - `sos_requests`
   - `responder_status`
   - `ai_predictions`
   - `dynamic_hazard_zones`
   - `responder_ai_insights`

### 1.4 Configure Row Level Security (RLS)

1. Go to **Authentication** → **Policies**
2. Ensure RLS is enabled for all tables
3. Create policies for public read access on emergency data

### 1.5 Get API Keys

1. Go to **Settings** → **API**
2. Copy the following values:
   - **Project URL**
   - **anon public key**
   - **service_role secret key**

## 🌤️ Step 2: OpenWeatherMap Setup

### 2.1 Create Account

1. Go to [OpenWeatherMap](https://openweathermap.org/api)
2. Sign up for free account
3. Verify email address

### 2.2 Get API Key

1. Go to **API Keys** section
2. Copy your API key
3. Note: Free tier allows 1000 calls/day

## 🚀 Step 3: Vercel Deployment

### 3.1 Prepare Repository

1. Ensure all code is committed to Git
2. Push to GitHub repository
3. Verify `package.json` has correct dependencies

### 3.2 Connect to Vercel

1. Go to [Vercel Dashboard](https://vercel.com/dashboard)
2. Click "New Project"
3. Import your GitHub repository
4. Configure project settings:
   - **Framework Preset**: Next.js
   - **Root Directory**: `./`
   - **Build Command**: `npm run build`
   - **Output Directory**: `.next`

### 3.3 Configure Environment Variables

In Vercel dashboard, go to **Settings** → **Environment Variables** and add:

```bash
# Supabase Configuration
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_anon_key_here
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key_here
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key_here

# Weather API
OPENWEATHER_API_KEY=your_openweather_key_here

# Optional Services
OSRM_BASE_URL=http://router.project-osrm.org
GOOGLE_MAPS_API_KEY=your_google_maps_key_here

# Security
JWT_SECRET=your_jwt_secret_here
ENCRYPTION_KEY=your_encryption_key_here

# Monitoring (Optional)
SENTRY_DSN=your_sentry_dsn_here
ANALYTICS_ID=your_analytics_id_here

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Cache Configuration
CACHE_TTL_SECONDS=600
```

### 3.4 Deploy

1. Click "Deploy" button
2. Wait for deployment to complete
3. Note the deployment URL

## 🔧 Step 4: Post-Deployment Configuration

### 4.1 Update Supabase Settings

1. Go to **Settings** → **API** in Supabase
2. Add your Vercel domain to **Site URL**:
   ```
   https://your-project.vercel.app
   ```

### 4.2 Configure CORS

1. In Supabase dashboard, go to **Settings** → **API**
2. Add your domain to **Additional redirect URLs**:
   ```
   https://your-project.vercel.app/**
   ```

### 4.3 Test Deployment

1. Visit your Vercel URL
2. Test API endpoints:
   ```bash
   # Test weather API
   curl https://your-project.vercel.app/api/weather/current?lat=30.742&lng=76.785
   
   # Test AI prediction
   curl -X POST https://your-project.vercel.app/api/ai/fire-predict \
     -H "Content-Type: application/json" \
     -d '{"fire_origin": [76.785, 30.742], "wind_speed": 15.5}'
   ```

## 📊 Step 5: Monitoring Setup

### 5.1 Vercel Analytics

1. Go to **Analytics** tab in Vercel dashboard
2. Enable analytics for your project
3. Monitor API usage and performance

### 5.2 Supabase Monitoring

1. Go to **Logs** in Supabase dashboard
2. Monitor database queries and performance
3. Set up alerts for errors

### 5.3 Custom Monitoring (Optional)

If using Sentry:

1. Create Sentry project
2. Add DSN to environment variables
3. Monitor errors and performance

## 🔄 Step 6: Continuous Deployment

### 6.1 Automatic Deployments

- Vercel automatically deploys on push to main branch
- Preview deployments for pull requests
- Environment-specific deployments

### 6.2 Database Migrations

For schema updates:

1. Update `scripts/ai-enhanced-schema.sql`
2. Run migrations in Supabase SQL Editor
3. Test in staging environment first

## 🛡️ Step 7: Security Configuration

### 7.1 API Security

1. **Rate Limiting**: Configured in Vercel
2. **CORS**: Configured in Supabase
3. **Authentication**: JWT tokens
4. **Input Validation**: All endpoints validate input

### 7.2 Environment Security

1. **Secrets**: Store in Vercel environment variables
2. **API Keys**: Rotate regularly
3. **Database**: Use service role key only server-side

## 📈 Step 8: Performance Optimization

### 8.1 Caching Strategy

- **Weather Data**: 10-minute cache
- **Route Calculations**: 1-hour cache
- **AI Predictions**: 24-hour cache
- **Static Assets**: CDN caching via Vercel

### 8.2 Database Optimization

- **Indexes**: Optimized for geographic queries
- **Connection Pooling**: Supabase handles automatically
- **Query Optimization**: Use prepared statements

## 🔧 Step 9: Maintenance

### 9.1 Regular Tasks

1. **Monitor API Usage**: Check rate limits
2. **Update Dependencies**: Regular npm updates
3. **Database Cleanup**: Automated via cron jobs
4. **Performance Review**: Monthly analysis

### 9.2 Backup Strategy

1. **Database**: Supabase automatic backups
2. **Code**: Git repository
3. **Environment**: Document all variables

## 🚨 Troubleshooting

### Common Issues

#### 1. Environment Variables Not Loading
```bash
# Check in Vercel dashboard
# Ensure variables are set for correct environment
# Redeploy after adding variables
```

#### 2. Database Connection Errors
```bash
# Verify Supabase URL and keys
# Check RLS policies
# Ensure service role key is used server-side
```

#### 3. API Rate Limits
```bash
# Check OpenWeatherMap usage
# Implement caching
# Consider upgrading API plan
```

#### 4. Real-time Connection Issues
```bash
# Check Supabase Realtime settings
# Verify WebSocket connections
# Check browser console for errors
```

### Debug Mode

Enable debug logging:

```bash
# Add to environment variables
DEBUG=true
NODE_ENV=development
```

## 📞 Support

### Getting Help

1. **Documentation**: Check API_DOCUMENTATION.md
2. **Issues**: Create GitHub issues
3. **Community**: Supabase and Vercel Discord
4. **Professional**: Contact for enterprise support

### Useful Links

- [Vercel Documentation](https://vercel.com/docs)
- [Supabase Documentation](https://supabase.com/docs)
- [OpenWeatherMap API](https://openweathermap.org/api)
- [Next.js Documentation](https://nextjs.org/docs)

## 🎯 Next Steps

After successful deployment:

1. **Load Testing**: Test with realistic traffic
2. **User Training**: Train emergency responders
3. **Monitoring**: Set up comprehensive monitoring
4. **Scaling**: Plan for increased usage
5. **Features**: Add new AI models and capabilities

---

*This deployment guide is updated with each release. For the latest version, check the GitHub repository.*