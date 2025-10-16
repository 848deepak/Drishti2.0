'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

export default function Home() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Check authentication on component mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        const token = document.cookie
          .split('; ')
          .find(row => row.startsWith('auth-token='))
          ?.split('=')[1];

        if (!token) {
          setAuthLoading(false);
          return;
        }

        const response = await fetch('/api/auth/me', {
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });

        const data = await response.json();

        if (data.success) {
          setUser(data.data.user);
          
          // Redirect to appropriate dashboard based on role
          const roleDashboards = {
            'user': '/dash/user',
            'police': '/dash/police',
            'fire_station': '/dash/fire',
            'ngo': '/dash/ngo',
            'admin': '/admin'
          };
          
          const dashboard = roleDashboards[data.data.user.role as keyof typeof roleDashboards];
          if (dashboard) {
            router.push(dashboard);
          }
        }
      } catch (error) {
        console.error('Auth check failed:', error);
      } finally {
        setAuthLoading(false);
      }
    };

    checkAuth();
  }, []);

  const handleLogout = () => {
    document.cookie = 'auth-token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT';
    setUser(null);
    window.location.reload();
  };

  const cards = [
    { 
      title: 'Emergency SOS', 
      href: '/sos', 
      desc: 'Send emergency requests and track response', 
      auth: false,
      icon: '🚨',
      color: 'red',
      priority: true
    },
    { 
      title: 'Responder Dashboard', 
      href: '/responder', 
      desc: 'View and claim emergency requests', 
      auth: true,
      icon: '👨‍🚒',
      color: 'blue'
    },
    { 
      title: 'Fire Department', 
      href: '/dash/fire', 
      desc: 'Fire department control center', 
      auth: true, 
      role: 'fire_station',
      icon: '🔥',
      color: 'orange'
    },
    { 
      title: 'Police Station', 
      href: '/dash/police', 
      desc: 'Police department dashboard', 
      auth: true, 
      role: 'police',
      icon: '👮‍♂️',
      color: 'blue'
    },
    { 
      title: 'Hospital', 
      href: '/dash/hospital', 
      desc: 'Medical emergency response', 
      auth: true, 
      role: 'ngo',
      icon: '🏥',
      color: 'green'
    },
    { 
      title: 'NGO Center', 
      href: '/dash/ngo', 
      desc: 'NGO coordination hub', 
      auth: true, 
      role: 'ngo',
      icon: '🤝',
      color: 'purple'
    },
    { 
      title: 'Admin Console', 
      href: '/admin', 
      desc: 'System administration panel', 
      auth: true, 
      role: 'admin',
      icon: '⚙️',
      color: 'gray'
    },
    { 
      title: 'Demo & Simulation', 
      href: '/demo', 
      desc: 'Interactive map and simulation demo', 
      auth: false,
      icon: '🗺️',
      color: 'indigo'
    },
  ];

  const getCardStyles = (card: { color: string }) => {
    const baseStyles = "group card-mobile transition-all duration-300 hover:scale-105 hover:shadow-large";
    const colorStyles = {
      red: "border-red-200 hover:border-red-300 bg-gradient-to-br from-red-50 to-red-100",
      blue: "border-blue-200 hover:border-blue-300 bg-gradient-to-br from-blue-50 to-blue-100",
      orange: "border-orange-200 hover:border-orange-300 bg-gradient-to-br from-orange-50 to-orange-100",
      green: "border-green-200 hover:border-green-300 bg-gradient-to-br from-green-50 to-green-100",
      purple: "border-purple-200 hover:border-purple-300 bg-gradient-to-br from-purple-50 to-purple-100",
      gray: "border-gray-200 hover:border-gray-300 bg-gradient-to-br from-gray-50 to-gray-100",
      indigo: "border-indigo-200 hover:border-indigo-300 bg-gradient-to-br from-indigo-50 to-indigo-100",
    };
    
    return `${baseStyles} ${colorStyles[card.color as keyof typeof colorStyles]}`;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-100">
      {/* Header */}
      <header className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-r from-red-600/10 via-red-500/5 to-transparent"></div>
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20 text-center">
          <div className="animate-fade-in">
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold text-slate-900 mb-4">
              Drishti 2.0
            </h1>
            <p className="text-lg sm:text-xl text-slate-600 mb-8 max-w-3xl mx-auto">
              AI-Driven Multi-Hazard Evacuation Optimization Platform
            </p>
            {authLoading ? (
              <div className="flex justify-center items-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
                <span className="ml-2 text-slate-600">Loading...</span>
              </div>
            ) : user ? (
              <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                <div className="text-center mb-4">
                  <p className="text-lg text-slate-700">Welcome back, <strong>{user.name}</strong>!</p>
                  <p className="text-sm text-slate-500">Role: {user.role}</p>
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                  <a 
                    href="/demo" 
                    className="btn-secondary btn-mobile text-lg px-8 py-4"
                  >
                    🗺️ View Demo
                  </a>
                  <button
                    onClick={handleLogout}
                    className="btn-outline btn-mobile text-lg px-8 py-4"
                  >
                    🚪 Logout
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-4 justify-center items-center">
                <a 
                  href="/auth" 
                  className="btn-primary btn-mobile text-lg px-8 py-4"
                >
                  🔐 Login / Sign Up
                </a>
                <a 
                  href="/demo" 
                  className="btn-secondary btn-mobile text-lg px-8 py-4"
                >
                  🗺️ View Demo
                </a>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-16">
        {/* Priority Emergency Section */}
        <div className="mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-6 text-center">
            Emergency Access
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
            {cards.filter(card => card.priority).map((card) => {
              const isAuthenticated = user !== null;
              const hasRequiredRole = !card.role || (user && user.role === card.role);
              const canAccess = !card.auth || (isAuthenticated && hasRequiredRole);
              
              return (
                <a 
                  key={card.href} 
                  href={canAccess ? card.href : '/auth'}
                  className={getCardStyles(card)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="text-3xl">{card.icon}</div>
                    {card.auth && !isAuthenticated && (
                      <span className="text-xs bg-orange-100 text-orange-800 px-2 py-1 rounded-full font-medium">
                        🔒 Auth Required
                      </span>
                    )}
                    {card.auth && isAuthenticated && !hasRequiredRole && (
                      <span className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded-full font-medium">
                        ❌ Wrong Role
                      </span>
                    )}
                    {card.auth && isAuthenticated && hasRequiredRole && (
                      <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full font-medium">
                        ✅ Accessible
                      </span>
                    )}
                  </div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 mb-2 group-hover:text-red-700 transition-colors">
                  {card.title}
                </h3>
                <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                  {card.desc}
                </p>
                {card.role && (
                  <div className="mt-3 text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-lg inline-block">
                    Required Role: {card.role.replace('_', ' ')}
                  </div>
                )}
                </a>
              );
            })}
          </div>
        </div>

        {/* All Services Grid */}
        <div className="mb-12">
          <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 mb-6 text-center">
            All Services
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
            {cards.map((card) => {
              const isAuthenticated = user !== null;
              const hasRequiredRole = !card.role || (user && user.role === card.role);
              const canAccess = !card.auth || (isAuthenticated && hasRequiredRole);
              
              return (
                <a 
                  key={card.href} 
                  href={canAccess ? card.href : '/auth'}
                  className={getCardStyles(card)}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div className="text-2xl sm:text-3xl">{card.icon}</div>
                    {card.auth && !isAuthenticated && (
                      <span className="text-xs bg-orange-100 text-orange-800 px-2 py-1 rounded-full font-medium">
                        🔒 Auth Required
                      </span>
                    )}
                    {card.auth && isAuthenticated && !hasRequiredRole && (
                      <span className="text-xs bg-red-100 text-red-800 px-2 py-1 rounded-full font-medium">
                        ❌ Wrong Role
                      </span>
                    )}
                    {card.auth && isAuthenticated && hasRequiredRole && (
                      <span className="text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full font-medium">
                        ✅ Accessible
                      </span>
                    )}
                  </div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 mb-2 group-hover:text-red-700 transition-colors">
                  {card.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  {card.desc}
                </p>
                {card.role && (
                  <div className="mt-3 text-xs text-slate-500 bg-slate-100 px-2 py-1 rounded-lg inline-block">
                    Required Role: {card.role.replace('_', ' ')}
                  </div>
                )}
                </a>
              );
            })}
          </div>
        </div>
        
        {/* Information Section */}
        <div className="card bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200">
          <div className="text-center mb-6">
            <h2 className="text-2xl sm:text-3xl font-bold text-blue-900 mb-4">
              🔐 Authentication & Access
            </h2>
            <p className="text-blue-700 text-lg">
              Choose the appropriate access level for your role
            </p>
          </div>
          
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-blue-800 mb-4 flex items-center">
                🌐 Public Access
              </h3>
              <ul className="space-y-3">
                <li className="flex items-start space-x-3">
                  <span className="text-green-500 text-lg">✓</span>
                  <div>
                    <strong className="text-blue-800">Emergency SOS</strong>
                    <p className="text-blue-700 text-sm">Send emergency requests without authentication</p>
                  </div>
                </li>
                <li className="flex items-start space-x-3">
                  <span className="text-green-500 text-lg">✓</span>
                  <div>
                    <strong className="text-blue-800">Demo & Simulation</strong>
                    <p className="text-blue-700 text-sm">View interactive maps and emergency simulations</p>
                  </div>
                </li>
              </ul>
            </div>
            
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-blue-800 mb-4 flex items-center">
                🔒 Authenticated Access
              </h3>
              <ul className="space-y-3">
                <li className="flex items-start space-x-3">
                  <span className="text-orange-500 text-lg">🔐</span>
                  <div>
                    <strong className="text-blue-800">Responder Dashboard</strong>
                    <p className="text-blue-700 text-sm">Any authenticated user can respond to emergencies</p>
                  </div>
                </li>
                <li className="flex items-start space-x-3">
                  <span className="text-orange-500 text-lg">🔐</span>
                  <div>
                    <strong className="text-blue-800">Role-Specific Dashboards</strong>
                    <p className="text-blue-700 text-sm">Fire, Police, Hospital, NGO, and Admin panels</p>
                  </div>
                </li>
              </ul>
            </div>
          </div>
          
          <div className="text-center">
            <a 
              href="/auth" 
              className="btn-primary btn-mobile text-lg px-8 py-4 inline-flex items-center space-x-2"
            >
              <span>Get Started</span>
              <span>→</span>
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}
