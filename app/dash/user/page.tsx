'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';

export default function UserDashboard() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = document.cookie
          .split('; ')
          .find(row => row.startsWith('auth-token='))
          ?.split('=')[1];

        if (!token) {
          router.push('/auth?redirect=/dash/user');
          return;
        }

        const response = await fetch('/api/auth/me', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        const data = await response.json();

        if (!data.success) {
          router.push('/auth?redirect=/dash/user');
          return;
        }

        if (data.data.user.role !== 'user') {
          // Redirect to appropriate dashboard based on role
          const roleDashboards = {
            'police': '/dash/police',
            'fire_station': '/dash/fire',
            'ngo': '/dash/ngo',
            'admin': '/admin'
          };
          router.push(roleDashboards[data.data.user.role as keyof typeof roleDashboards] || '/');
          return;
        }

        setUser(data.data.user);
      } catch (error) {
        console.error('Auth check failed:', error);
        router.push('/auth?redirect=/dash/user');
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
  }, [router]);

  const handleLogout = () => {
    document.cookie = 'auth-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    router.push('/');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-slate-600">Loading dashboard...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null; // Will redirect
  }

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-slate-900">User Dashboard</h1>
            </div>
            <div className="flex items-center space-x-4">
              <span className="text-slate-600">Welcome, {user.name}</span>
              <button
                onClick={handleLogout}
                className="bg-red-600 text-white px-4 py-2 rounded hover:bg-red-700"
              >
                Logout
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Quick Actions */}
          <div className="lg:col-span-2">
            <h2 className="text-2xl font-bold text-slate-900 mb-6">Quick Actions</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <Link
                href="/sos"
                className="bg-red-600 text-white p-6 rounded-lg hover:bg-red-700 transition-colors"
              >
                <div className="flex items-center">
                  <span className="text-3xl mr-4">🚨</span>
                  <div>
                    <h3 className="text-lg font-semibold">Emergency SOS</h3>
                    <p className="text-red-100">Send emergency request</p>
                  </div>
                </div>
              </Link>

              <Link
                href="/demo"
                className="bg-blue-600 text-white p-6 rounded-lg hover:bg-blue-700 transition-colors"
              >
                <div className="flex items-center">
                  <span className="text-3xl mr-4">🗺️</span>
                  <div>
                    <h3 className="text-lg font-semibold">View Demo</h3>
                    <p className="text-blue-100">Interactive simulation</p>
                  </div>
                </div>
              </Link>
            </div>
          </div>

          {/* User Info */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">Account Information</h3>
            <div className="space-y-3">
              <div>
                <label className="text-sm font-medium text-slate-600">Name</label>
                <p className="text-slate-900">{user.name}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600">Email</label>
                <p className="text-slate-900">{user.email || 'Not provided'}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600">Phone</label>
                <p className="text-slate-900">{user.phone}</p>
              </div>
              <div>
                <label className="text-sm font-medium text-slate-600">Role</label>
                <p className="text-slate-900 capitalize">{user.role}</p>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
