'use client';

import { useState, useEffect } from 'react';

interface DashboardStats {
  active_sos: number;
  high_risk_tiles: number;
  active_responders: number;
  recent_predictions: number;
}

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats>({
    active_sos: 0,
    high_risk_tiles: 0,
    active_responders: 0,
    recent_predictions: 0
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardStats();
    const interval = setInterval(fetchDashboardStats, 30000); // Refresh every 30s
    return () => clearInterval(interval);
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const response = await fetch('/api/admin/stats');
      if (response.ok) {
        const data = await response.json();
        setStats(data.data);
      }
    } catch (error) {
      console.error('Error fetching stats:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-100 p-8">
      <div className="max-w-7xl mx-auto">
        <h1 className="text-3xl font-bold text-gray-900 mb-8">
          Emergency Response Admin Dashboard
        </h1>

        {/* Stats Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard
            title="Active SOS"
            value={stats.active_sos}
            color="red"
            loading={loading}
          />
          <StatCard
            title="High Risk Tiles"
            value={stats.high_risk_tiles}
            color="orange"
            loading={loading}
          />
          <StatCard
            title="Active Responders"
            value={stats.active_responders}
            color="green"
            loading={loading}
          />
          <StatCard
            title="Recent Predictions"
            value={stats.recent_predictions}
            color="blue"
            loading={loading}
          />
        </div>

        {/* Quick Actions */}
        <div className="bg-white rounded-lg shadow p-6 mb-8">
          <h2 className="text-xl font-semibold mb-4">Quick Actions</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <ActionButton
              label="Run ML Predictions"
              onClick={() => runMLPredictions()}
              color="blue"
            />
            <ActionButton
              label="Send Test Alert"
              onClick={() => sendTestAlert()}
              color="yellow"
            />
            <ActionButton
              label="View All SOS"
              href="/admin/sos"
              color="red"
            />
          </div>
        </div>

        {/* System Status */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold mb-4">System Status</h2>
            <div className="space-y-3">
              <StatusItem label="API" status="operational" />
              <StatusItem label="Database" status="operational" />
              <StatusItem label="ML Pipeline" status="operational" />
              <StatusItem label="Notifications" status="operational" />
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <h2 className="text-xl font-semibold mb-4">Recent Activity</h2>
            <div className="space-y-2 text-sm text-gray-600">
              <p>Loading activity feed...</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function StatCard({ 
  title, 
  value, 
  color, 
  loading 
}: { 
  title: string; 
  value: number; 
  color: string; 
  loading: boolean;
}) {
  const colorClasses = {
    red: 'bg-red-500',
    orange: 'bg-orange-500',
    green: 'bg-green-500',
    blue: 'bg-blue-500'
  };

  return (
    <div className="bg-white rounded-lg shadow p-6">
      <h3 className="text-sm font-medium text-gray-600 mb-2">{title}</h3>
      {loading ? (
        <div className="h-8 bg-gray-200 rounded animate-pulse"></div>
      ) : (
        <div className="flex items-baseline">
          <p className="text-3xl font-bold text-gray-900">{value}</p>
          <div className={`ml-3 w-3 h-3 rounded-full ${colorClasses[color as keyof typeof colorClasses]}`}></div>
        </div>
      )}
    </div>
  );
}

function ActionButton({ 
  label, 
  onClick, 
  href, 
  color 
}: { 
  label: string; 
  onClick?: () => void; 
  href?: string; 
  color: string;
}) {
  const colorClasses = {
    blue: 'bg-blue-600 hover:bg-blue-700',
    yellow: 'bg-yellow-600 hover:bg-yellow-700',
    red: 'bg-red-600 hover:bg-red-700'
  };

  const Component = href ? 'a' : 'button';
  const props = href ? { href } : { onClick };

  return (
    <Component
      {...props}
      className={`${colorClasses[color as keyof typeof colorClasses]} text-white px-4 py-3 rounded-lg text-center font-medium transition-colors`}
    >
      {label}
    </Component>
  );
}

function StatusItem({ label, status }: { label: string; status: string }) {
  const statusColor = status === 'operational' ? 'text-green-600' : 'text-red-600';
  
  return (
    <div className="flex justify-between items-center">
      <span className="text-gray-700">{label}</span>
      <span className={`font-medium ${statusColor}`}>
        {status === 'operational' ? '● Operational' : '● Down'}
      </span>
    </div>
  );
}

async function runMLPredictions() {
  try {
    const response = await fetch('/api/ml/predict', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ city_name: 'chandigarh' })
    });
    
    if (response.ok) {
      alert('ML predictions started successfully');
    } else {
      alert('Failed to start ML predictions');
    }
  } catch (error) {
    alert('Error starting ML predictions');
  }
}

async function sendTestAlert() {
  try {
    const response = await fetch('/api/notifications/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        tile_ids: ['test'],
        hazard_type: 'test',
        severity: 'low'
      })
    });
    
    if (response.ok) {
      alert('Test alert sent successfully');
    } else {
      alert('Failed to send test alert');
    }
  } catch (error) {
    alert('Error sending test alert');
  }
}


