'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';

export default function PoliceDashboard() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<any>(null);

  const checkAuth = useCallback(async () => {
    try {
      const token = document.cookie
        .split('; ')
        .find(row => row.startsWith('auth-token='))
        ?.split('=')[1];

      if (!token) {
        router.push('/auth?redirect=/dash/police&error=no_token');
        return;
      }

      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      const data = await response.json();

      if (!data.success) {
        router.push('/auth?redirect=/dash/police&error=invalid_token');
        return;
      }

      if (data.data.user.role !== 'police' && data.data.user.role !== 'admin') {
        router.push('/auth?redirect=/dash/police&error=insufficient_permissions');
        return;
      }

      setUser(data.data.user);
    } catch (error) {
      console.error('Auth check failed:', error);
      router.push('/auth?redirect=/dash/police&error=auth_failed');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    checkAuth();
  }, [checkAuth]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-slate-600">Checking authentication...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <div className="max-w-7xl mx-auto p-6">
        <div className="bg-white rounded-lg shadow-lg p-6">
          <h1 className="text-3xl font-bold text-gray-900 mb-4">👮 Police Dashboard</h1>
          <p className="text-gray-600 mb-6">Welcome, {user?.name || 'Officer'}! You are logged in as a Police Officer.</p>
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
              <h3 className="font-semibold text-blue-900 mb-2">Active Emergencies</h3>
              <p className="text-2xl font-bold text-blue-600">0</p>
            </div>
            
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <h3 className="font-semibold text-green-900 mb-2">Resolved Today</h3>
              <p className="text-2xl font-bold text-green-600">0</p>
            </div>
            
            <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
              <h3 className="font-semibold text-orange-900 mb-2">Response Time</h3>
              <p className="text-2xl font-bold text-orange-600">--</p>
            </div>
          </div>
          
          <div className="mt-8">
            <a 
              href="/responder" 
              className="inline-flex items-center px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
            >
              🚨 Go to Emergency Responder Dashboard
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}


