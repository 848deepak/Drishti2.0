'use client';

import { useMapStore } from '@/store/useMapStore';
import { Clock, Users, Shield, TrendingUp } from 'lucide-react';

const KPIDashboard: React.FC = () => {
  const { kpis, isCalculating } = useMapStore();

  if (!kpis && !isCalculating) {
    return (
      <div className="space-y-4">
        <h3 className="text-lg sm:text-xl font-semibold text-slate-900">Performance Metrics</h3>
        <div className="text-center py-8 text-slate-500">
          <Clock className="w-8 h-8 mx-auto mb-3 opacity-50" />
          <p className="text-sm sm:text-base">Calculate a route to see performance metrics</p>
        </div>
      </div>
    );
  }

  if (isCalculating) {
    return (
      <div className="space-y-4">
        <h3 className="text-lg sm:text-xl font-semibold text-slate-900">Performance Metrics</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="kpi-card animate-pulse">
            <div className="h-6 sm:h-8 bg-slate-200 rounded mb-2"></div>
            <div className="h-3 sm:h-4 bg-slate-200 rounded"></div>
          </div>
          <div className="kpi-card animate-pulse">
            <div className="h-6 sm:h-8 bg-slate-200 rounded mb-2"></div>
            <div className="h-3 sm:h-4 bg-slate-200 rounded"></div>
          </div>
          <div className="kpi-card animate-pulse">
            <div className="h-6 sm:h-8 bg-slate-200 rounded mb-2"></div>
            <div className="h-3 sm:h-4 bg-slate-200 rounded"></div>
          </div>
          <div className="kpi-card animate-pulse">
            <div className="h-6 sm:h-8 bg-slate-200 rounded mb-2"></div>
            <div className="h-3 sm:h-4 bg-slate-200 rounded"></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h3 className="text-lg sm:text-xl font-semibold text-slate-900">Performance Metrics</h3>
      
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
        {/* Time Saved */}
        <div className="kpi-card">
          <div className="flex items-center space-x-2 mb-2">
            <Clock className="w-4 h-4 text-red-600" />
            <span className="text-xs font-medium text-slate-600 uppercase tracking-wide">
              Time Saved
            </span>
          </div>
          <div className="kpi-value text-red-600">
            {kpis?.timeSavedVsStatic && kpis.timeSavedVsStatic > 0 ? `+${kpis.timeSavedVsStatic.toFixed(1)}m` : '0m'}
          </div>
          <div className="kpi-label">vs Static Route</div>
        </div>

        {/* Evacuees Served */}
        <div className="kpi-card">
          <div className="flex items-center space-x-2 mb-2">
            <Users className="w-4 h-4 text-emerald-600" />
            <span className="text-xs font-medium text-slate-600 uppercase tracking-wide">
              Capacity
            </span>
          </div>
          <div className="kpi-value text-emerald-600">
            {kpis?.evacueesCapacityServed?.toLocaleString() || '0'}
          </div>
          <div className="kpi-label">Evacuees Served</div>
        </div>

        {/* Risk Reduction */}
        <div className="kpi-card">
          <div className="flex items-center space-x-2 mb-2">
            <Shield className="w-4 h-4 text-blue-600" />
            <span className="text-xs font-medium text-slate-600 uppercase tracking-wide">
              Risk Reduction
            </span>
          </div>
          <div className="kpi-value text-blue-600">
            {kpis?.riskReduction ? `${(kpis.riskReduction * 100).toFixed(1)}%` : '0%'}
          </div>
          <div className="kpi-label">Hazard Avoidance</div>
        </div>

        {/* Performance */}
        <div className="kpi-card">
          <div className="flex items-center space-x-2 mb-2">
            <TrendingUp className="w-4 h-4 text-purple-600" />
            <span className="text-xs font-medium text-slate-600 uppercase tracking-wide">
              Performance
            </span>
          </div>
          <div className="kpi-value text-purple-600">
            &lt;1s
          </div>
          <div className="kpi-label">Recalculation Time</div>
        </div>
      </div>

      {/* Additional Metrics */}
      {kpis && (
        <div className="card-mobile bg-gradient-to-br from-slate-50 to-slate-100 border-slate-200">
          <h4 className="font-semibold text-slate-900 text-sm sm:text-base mb-3">Route Details</h4>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs sm:text-sm text-slate-600">
            <div className="flex justify-between items-center p-2 bg-white rounded-lg">
              <span className="font-medium">Total Time:</span> 
              <span className="font-semibold text-slate-900">{kpis.totalTravelTime?.toFixed(1)}m</span>
            </div>
            <div className="flex justify-between items-center p-2 bg-white rounded-lg">
              <span className="font-medium">Segments:</span> 
              <span className="font-semibold text-slate-900">{kpis.segmentsAvoided || 0}</span>
            </div>
          </div>
        </div>
      )}

      {/* Performance Indicator */}
      <div className="card-mobile bg-gradient-to-br from-emerald-50 to-green-50 border-emerald-200">
        <div className="flex items-center space-x-3">
          <div className="w-3 h-3 bg-emerald-500 rounded-full animate-pulse"></div>
          <span className="text-sm sm:text-base font-semibold text-emerald-800">
            DRTCCR Algorithm Active
          </span>
        </div>
        <p className="text-xs sm:text-sm text-emerald-700 mt-2 bg-emerald-100 p-2 rounded-lg">
          Dynamic Real-Time Capacity Constrained Routing
        </p>
      </div>
    </div>
  );
};

export default KPIDashboard;
