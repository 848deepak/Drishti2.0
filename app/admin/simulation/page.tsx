'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { Play, Pause, Square, RotateCcw, Settings, AlertTriangle, Users, MapPin, Clock, Activity, TrendingUp, Zap } from 'lucide-react';
import SimulationPlayer from '@/components/SimulationPlayer';
import MapVisualization from '@/components/MapVisualization';

// ===== TYPE DEFINITIONS =====

interface SimulationScenario {
  id: string;
  name: string;
  description: string;
  scenarioType: 'single_hazard' | 'multi_hazard' | 'cascading';
  difficultyLevel: 'easy' | 'medium' | 'hard' | 'expert';
  expectedDurationHours: number;
  isPublic: boolean;
}

interface ActiveSimulation {
  id: string;
  scenarioId: string;
  scenarioName: string;
  status: 'running' | 'paused' | 'completed' | 'stopped';
  startTime: Date;
  currentTime: Date;
  speedMultiplier: number;
  metrics: {
    totalAreaAffected: number;
    totalPopulationAtRisk: number;
    totalBuildingsAffected: number;
    evacuationProgress: number;
  };
}

interface SystemMetrics {
  activeSimulations: number;
  totalSimulations: number;
  averageResponseTime: number;
  systemLoad: number;
  memoryUsage: number;
  cpuUsage: number;
}

// ===== ADMIN SIMULATION PAGE =====

const AdminSimulationPage: React.FC = () => {
  // State management
  const [scenarios, setScenarios] = useState<SimulationScenario[]>([]);
  const [activeSimulations, setActiveSimulations] = useState<ActiveSimulation[]>([]);
  const [selectedSimulation, setSelectedSimulation] = useState<string | null>(null);
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // ===== EFFECTS =====

  useEffect(() => {
    loadInitialData();
  }, []);

  useEffect(() => {
    // Set up real-time updates
    const interval = setInterval(() => {
      loadActiveSimulations();
      loadSystemMetrics();
    }, 5000); // Update every 5 seconds

    return () => clearInterval(interval);
  }, []);

  // ===== DATA LOADING =====

  const loadInitialData = async () => {
    setIsLoading(true);
    setError(null);

    try {
      await Promise.all([
        loadScenarios(),
        loadActiveSimulations(),
        loadSystemMetrics()
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data');
    } finally {
      setIsLoading(false);
    }
  };

  const loadScenarios = async () => {
    try {
      const response = await fetch('/api/simulation/scenarios');
      if (!response.ok) throw new Error('Failed to load scenarios');
      
      const data = await response.json();
      setScenarios(data.scenarios || []);
    } catch (err) {
      console.error('Failed to load scenarios:', err);
    }
  };

  const loadActiveSimulations = async () => {
    try {
      const response = await fetch('/api/simulation/active');
      if (!response.ok) throw new Error('Failed to load active simulations');
      
      const data = await response.json();
      setActiveSimulations(data.simulations || []);
    } catch (err) {
      console.error('Failed to load active simulations:', err);
    }
  };

  const loadSystemMetrics = async () => {
    try {
      const response = await fetch('/api/simulation/metrics');
      if (!response.ok) throw new Error('Failed to load system metrics');
      
      const data = await response.json();
      setSystemMetrics(data.metrics);
    } catch (err) {
      console.error('Failed to load system metrics:', err);
    }
  };

  // ===== SIMULATION CONTROL =====

  const startSimulation = async (scenarioId: string) => {
    try {
      const response = await fetch('/api/simulation/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scenarioId, speedMultiplier: 1.0 })
      });

      if (!response.ok) throw new Error('Failed to start simulation');

      const data = await response.json();
      setSelectedSimulation(data.simulationId);
      await loadActiveSimulations();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start simulation');
    }
  };

  const controlSimulation = async (simulationId: string, action: string) => {
    try {
      const response = await fetch('/api/simulation/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ simulationId, action })
      });

      if (!response.ok) throw new Error(`Failed to ${action} simulation`);

      await loadActiveSimulations();
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to ${action} simulation`);
    }
  };

  const stopSimulation = async (simulationId: string) => {
    await controlSimulation(simulationId, 'stop');
    if (selectedSimulation === simulationId) {
      setSelectedSimulation(null);
    }
  };

  // ===== RENDER HELPERS =====

  const getStatusColor = (status: string): string => {
    switch (status) {
      case 'running': return 'text-green-600 bg-green-100';
      case 'paused': return 'text-yellow-600 bg-yellow-100';
      case 'completed': return 'text-blue-600 bg-blue-100';
      case 'stopped': return 'text-red-600 bg-red-100';
      default: return 'text-gray-600 bg-gray-100';
    }
  };

  const getDifficultyColor = (difficulty: string): string => {
    switch (difficulty) {
      case 'easy': return 'text-green-600';
      case 'medium': return 'text-yellow-600';
      case 'hard': return 'text-orange-600';
      case 'expert': return 'text-red-600';
      default: return 'text-gray-600';
    }
  };

  const formatDuration = (startTime: Date, currentTime: Date): string => {
    const duration = currentTime.getTime() - startTime.getTime();
    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  };

  // ===== RENDER =====

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span className="ml-2 text-gray-600">Loading simulation control center...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-64">
        <AlertTriangle className="h-6 w-6 text-red-500 mr-2" />
        <span className="text-red-600">{error}</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900">Disaster Simulation Control Center</h1>
          <p className="text-gray-600 mt-2">Monitor and control real-time disaster progression simulations</p>
        </div>

        {/* System Metrics */}
        {systemMetrics && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
            <div className="bg-white p-6 rounded-lg shadow">
              <div className="flex items-center">
                <Activity className="h-8 w-8 text-blue-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Active Simulations</p>
                  <p className="text-2xl font-bold text-gray-900">{systemMetrics.activeSimulations}</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow">
              <div className="flex items-center">
                <TrendingUp className="h-8 w-8 text-green-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">System Load</p>
                  <p className="text-2xl font-bold text-gray-900">{systemMetrics.systemLoad.toFixed(1)}%</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow">
              <div className="flex items-center">
                <Zap className="h-8 w-8 text-yellow-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Avg Response Time</p>
                  <p className="text-2xl font-bold text-gray-900">{systemMetrics.averageResponseTime.toFixed(0)}ms</p>
                </div>
              </div>
            </div>

            <div className="bg-white p-6 rounded-lg shadow">
              <div className="flex items-center">
                <Clock className="h-8 w-8 text-purple-600" />
                <div className="ml-4">
                  <p className="text-sm font-medium text-gray-600">Total Simulations</p>
                  <p className="text-2xl font-bold text-gray-900">{systemMetrics.totalSimulations}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column - Scenarios & Active Simulations */}
          <div className="lg:col-span-1 space-y-6">
            {/* Available Scenarios */}
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Available Scenarios</h2>
              <div className="space-y-3">
                {scenarios.map(scenario => (
                  <div key={scenario.id} className="border rounded-lg p-4 hover:bg-gray-50">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="font-medium text-gray-900">{scenario.name}</h3>
                        <p className="text-sm text-gray-600">{scenario.description}</p>
                        <div className="flex items-center space-x-2 mt-2">
                          <span className={`text-xs font-medium ${getDifficultyColor(scenario.difficultyLevel)}`}>
                            {scenario.difficultyLevel.toUpperCase()}
                          </span>
                          <span className="text-xs text-gray-500">
                            {scenario.expectedDurationHours}h
                          </span>
                          <span className="text-xs text-gray-500">
                            {scenario.scenarioType.replace('_', ' ')}
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => startSimulation(scenario.id)}
                        className="flex items-center space-x-1 px-3 py-1 bg-blue-600 text-white rounded-md hover:bg-blue-700 text-sm"
                      >
                        <Play className="h-4 w-4" />
                        <span>Start</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Active Simulations */}
            <div className="bg-white rounded-lg shadow p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">Active Simulations</h2>
              <div className="space-y-3">
                {activeSimulations.map(simulation => (
                  <div key={simulation.id} className="border rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-medium text-gray-900">{simulation.scenarioName}</h3>
                      <span className={`px-2 py-1 rounded-full text-xs font-medium ${getStatusColor(simulation.status)}`}>
                        {simulation.status.toUpperCase()}
                      </span>
                    </div>
                    
                    <div className="text-sm text-gray-600 space-y-1">
                      <div className="flex items-center space-x-2">
                        <Clock className="h-4 w-4" />
                        <span>Duration: {formatDuration(simulation.startTime, simulation.currentTime)}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <MapPin className="h-4 w-4" />
                        <span>Area: {simulation.metrics.totalAreaAffected.toFixed(1)} km²</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Users className="h-4 w-4" />
                        <span>At Risk: {simulation.metrics.totalPopulationAtRisk.toLocaleString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center space-x-2 mt-3">
                      <button
                        onClick={() => setSelectedSimulation(simulation.id)}
                        className="flex-1 px-3 py-1 bg-gray-600 text-white rounded-md hover:bg-gray-700 text-sm"
                      >
                        View
                      </button>
                      
                      {simulation.status === 'running' ? (
                        <button
                          onClick={() => controlSimulation(simulation.id, 'pause')}
                          className="px-3 py-1 bg-yellow-600 text-white rounded-md hover:bg-yellow-700 text-sm"
                        >
                          <Pause className="h-4 w-4" />
                        </button>
                      ) : (
                        <button
                          onClick={() => controlSimulation(simulation.id, 'resume')}
                          className="px-3 py-1 bg-green-600 text-white rounded-md hover:bg-green-700 text-sm"
                        >
                          <Play className="h-4 w-4" />
                        </button>
                      )}
                      
                      <button
                        onClick={() => stopSimulation(simulation.id)}
                        className="px-3 py-1 bg-red-600 text-white rounded-md hover:bg-red-700 text-sm"
                      >
                        <Square className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column - Simulation Player & Map */}
          <div className="lg:col-span-2 space-y-6">
            {/* Simulation Player */}
            {selectedSimulation ? (
              <SimulationPlayer
                simulationId={selectedSimulation}
                className="w-full"
              />
            ) : (
              <div className="bg-white rounded-lg shadow p-6">
                <div className="text-center py-12">
                  <Settings className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-gray-900 mb-2">No Simulation Selected</h3>
                  <p className="text-gray-600">Select a simulation from the active simulations list to view details and controls.</p>
                </div>
              </div>
            )}

            {/* Map Visualization */}
            <div className="bg-white rounded-lg shadow">
              <div className="p-4 border-b">
                <h3 className="text-lg font-semibold text-gray-900">Disaster Progression Map</h3>
                <p className="text-sm text-gray-600">Real-time visualization of disaster progression and evacuation routes</p>
              </div>
              <div className="h-96">
                <MapVisualization />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminSimulationPage;
