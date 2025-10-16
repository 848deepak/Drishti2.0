'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Play, Pause, RotateCcw, SkipForward, SkipBack, Settings, AlertTriangle, Users, MapPin, Clock } from 'lucide-react';

// ===== TYPE DEFINITIONS =====

interface SimulationPlayerProps {
  simulationId?: string;
  onSimulationUpdate?: (update: any) => void;
  onTimeChange?: (timestamp: Date) => void;
  className?: string;
}

interface SimulationState {
  id: string;
  status: 'running' | 'paused' | 'stopped' | 'completed';
  currentTime: Date;
  startTime: Date;
  endTime: Date;
  speedMultiplier: number;
  metrics: {
    totalAreaAffected: number;
    totalPopulationAtRisk: number;
    totalBuildingsAffected: number;
    evacuationProgress: number;
    routesRecalculated: number;
    notificationsSent: number;
  };
}

interface TimelineEvent {
  timestamp: Date;
  type: 'fire_spread' | 'flood_expansion' | 'earthquake_aftershock' | 'route_update' | 'notification';
  description: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
}

// ===== SIMULATION PLAYER COMPONENT =====

const SimulationPlayer: React.FC<SimulationPlayerProps> = ({
  simulationId,
  onSimulationUpdate,
  onTimeChange,
  className = ''
}) => {
  // State management
  const [simulationState, setSimulationState] = useState<SimulationState | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [timelineEvents, setTimelineEvents] = useState<TimelineEvent[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Refs
  const timelineRef = useRef<HTMLDivElement>(null);
  const animationFrameRef = useRef<number>();
  const lastUpdateTime = useRef<number>(0);

  // Speed options
  const speedOptions = [
    { value: 0.5, label: '0.5x' },
    { value: 1, label: '1x' },
    { value: 2, label: '2x' },
    { value: 5, label: '5x' },
    { value: 10, label: '10x' }
  ];

  // ===== EFFECTS =====

  useEffect(() => {
    if (simulationId) {
      loadSimulationState();
    }
  }, [simulationId]);

  useEffect(() => {
    if (isPlaying) {
      startAnimation();
    } else {
      stopAnimation();
    }

    return () => stopAnimation();
  }, [isPlaying, speedMultiplier]);

  useEffect(() => {
    if (onTimeChange) {
      onTimeChange(currentTime);
    }
  }, [currentTime, onTimeChange]);

  // ===== ANIMATION LOOP =====

  const startAnimation = useCallback(() => {
    const animate = (timestamp: number) => {
      if (!isPlaying) return;

      const deltaTime = timestamp - lastUpdateTime.current;
      const simulationDelta = deltaTime * speedMultiplier;

      if (simulationState) {
        const newTime = new Date(currentTime.getTime() + simulationDelta);
        
        if (newTime <= simulationState.endTime) {
          setCurrentTime(newTime);
          lastUpdateTime.current = timestamp;
        } else {
          // Simulation completed
          setIsPlaying(false);
          setCurrentTime(simulationState.endTime);
        }
      }

      animationFrameRef.current = requestAnimationFrame(animate);
    };

    lastUpdateTime.current = performance.now();
    animationFrameRef.current = requestAnimationFrame(animate);
  }, [isPlaying, speedMultiplier, simulationState, currentTime]);

  const stopAnimation = useCallback(() => {
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = undefined;
    }
  }, []);

  // ===== API CALLS =====

  const loadSimulationState = async () => {
    if (!simulationId) return;

    setIsLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/simulation/state?simulationId=${simulationId}`);
      if (!response.ok) {
        throw new Error('Failed to load simulation state');
      }

      const data = await response.json();
      setSimulationState(data);
      setCurrentTime(new Date(data.currentTime));
      setIsPlaying(data.status === 'running');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load simulation');
    } finally {
      setIsLoading(false);
    }
  };

  const startSimulation = async () => {
    if (!simulationId) return;

    try {
      const response = await fetch('/api/simulation/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          simulationId,
          action: 'start'
        })
      });

      if (response.ok) {
        setIsPlaying(true);
        await loadSimulationState();
      }
    } catch (err) {
      setError('Failed to start simulation');
    }
  };

  const pauseSimulation = async () => {
    if (!simulationId) return;

    try {
      const response = await fetch('/api/simulation/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          simulationId,
          action: 'pause'
        })
      });

      if (response.ok) {
        setIsPlaying(false);
      }
    } catch (err) {
      setError('Failed to pause simulation');
    }
  };

  const resetSimulation = async () => {
    if (!simulationId) return;

    try {
      const response = await fetch('/api/simulation/control', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          simulationId,
          action: 'reset'
        })
      });

      if (response.ok) {
        setIsPlaying(false);
        await loadSimulationState();
      }
    } catch (err) {
      setError('Failed to reset simulation');
    }
  };

  // ===== TIMELINE HANDLERS =====

  const handleTimelineClick = (event: React.MouseEvent<HTMLDivElement>) => {
    if (!simulationState || !timelineRef.current) return;

    const rect = timelineRef.current.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const timelineWidth = rect.width;
    const progress = clickX / timelineWidth;

    const totalDuration = simulationState.endTime.getTime() - simulationState.startTime.getTime();
    const newTime = new Date(simulationState.startTime.getTime() + (totalDuration * progress));
    
    setCurrentTime(newTime);
  };

  const handleSpeedChange = (newSpeed: number) => {
    setSpeedMultiplier(newSpeed);
  };

  // ===== UTILITY FUNCTIONS =====

  const formatTime = (date: Date): string => {
    return date.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  };

  const formatDuration = (start: Date, end: Date): string => {
    const duration = end.getTime() - start.getTime();
    const hours = Math.floor(duration / (1000 * 60 * 60));
    const minutes = Math.floor((duration % (1000 * 60 * 60)) / (1000 * 60));
    return `${hours}h ${minutes}m`;
  };

  const getProgressPercentage = (): number => {
    if (!simulationState) return 0;
    
    const totalDuration = simulationState.endTime.getTime() - simulationState.startTime.getTime();
    const currentDuration = currentTime.getTime() - simulationState.startTime.getTime();
    
    return Math.min(100, Math.max(0, (currentDuration / totalDuration) * 100));
  };

  const getStatusColor = (): string => {
    if (!simulationState) return 'bg-gray-500';
    
    switch (simulationState.status) {
      case 'running': return 'bg-green-500';
      case 'paused': return 'bg-yellow-500';
      case 'completed': return 'bg-blue-500';
      case 'stopped': return 'bg-red-500';
      default: return 'bg-gray-500';
    }
  };

  // ===== RENDER =====

  if (isLoading) {
    return (
      <div className={`flex items-center justify-center p-8 ${className}`}>
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <span className="ml-2 text-gray-600">Loading simulation...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div className={`flex items-center justify-center p-8 ${className}`}>
        <AlertTriangle className="h-6 w-6 text-red-500 mr-2" />
        <span className="text-red-600">{error}</span>
      </div>
    );
  }

  if (!simulationState) {
    return (
      <div className={`flex items-center justify-center p-8 ${className}`}>
        <span className="text-gray-600">No simulation selected</span>
      </div>
    );
  }

  return (
    <div className={`bg-white rounded-lg shadow-lg p-6 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-4">
          <h3 className="text-lg font-semibold text-gray-900">Disaster Simulation</h3>
          <div className={`w-3 h-3 rounded-full ${getStatusColor()}`}></div>
          <span className="text-sm text-gray-600">
            {simulationState.status.charAt(0).toUpperCase() + simulationState.status.slice(1)}
          </span>
        </div>
        
        <div className="flex items-center space-x-2">
          <Clock className="h-4 w-4 text-gray-500" />
          <span className="text-sm text-gray-600">
            {formatTime(currentTime)}
          </span>
        </div>
      </div>

      {/* Timeline */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm text-gray-600">
            {formatTime(simulationState.startTime)}
          </span>
          <span className="text-sm text-gray-600">
            {formatTime(simulationState.endTime)}
          </span>
        </div>
        
        <div
          ref={timelineRef}
          className="relative h-4 bg-gray-200 rounded-full cursor-pointer"
          onClick={handleTimelineClick}
        >
          <div
            className="absolute top-0 left-0 h-full bg-blue-500 rounded-full transition-all duration-300"
            style={{ width: `${getProgressPercentage()}%` }}
          ></div>
          
          <div
            className="absolute top-0 w-1 h-full bg-blue-700 rounded-full cursor-pointer"
            style={{ left: `${getProgressPercentage()}%`, transform: 'translateX(-50%)' }}
          ></div>
        </div>
        
        <div className="flex items-center justify-between mt-2">
          <span className="text-xs text-gray-500">
            Duration: {formatDuration(simulationState.startTime, simulationState.endTime)}
          </span>
          <span className="text-xs text-gray-500">
            {getProgressPercentage().toFixed(1)}% complete
          </span>
        </div>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center space-x-2">
          <button
            onClick={isPlaying ? pauseSimulation : startSimulation}
            className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            <span>{isPlaying ? 'Pause' : 'Play'}</span>
          </button>
          
          <button
            onClick={resetSimulation}
            className="flex items-center space-x-2 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset</span>
          </button>
        </div>

        <div className="flex items-center space-x-4">
          <label className="text-sm text-gray-600">Speed:</label>
          <select
            value={speedMultiplier}
            onChange={(e) => handleSpeedChange(Number(e.target.value))}
            className="px-3 py-1 border border-gray-300 rounded-md text-sm"
          >
            {speedOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Metrics Dashboard */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-red-50 p-4 rounded-lg">
          <div className="flex items-center space-x-2 mb-2">
            <MapPin className="h-5 w-5 text-red-600" />
            <span className="text-sm font-medium text-red-800">Area Affected</span>
          </div>
          <div className="text-2xl font-bold text-red-900">
            {simulationState.metrics.totalAreaAffected.toFixed(1)} km²
          </div>
        </div>

        <div className="bg-orange-50 p-4 rounded-lg">
          <div className="flex items-center space-x-2 mb-2">
            <Users className="h-5 w-5 text-orange-600" />
            <span className="text-sm font-medium text-orange-800">At Risk</span>
          </div>
          <div className="text-2xl font-bold text-orange-900">
            {simulationState.metrics.totalPopulationAtRisk.toLocaleString()}
          </div>
        </div>

        <div className="bg-yellow-50 p-4 rounded-lg">
          <div className="flex items-center space-x-2 mb-2">
            <AlertTriangle className="h-5 w-5 text-yellow-600" />
            <span className="text-sm font-medium text-yellow-800">Buildings</span>
          </div>
          <div className="text-2xl font-bold text-yellow-900">
            {simulationState.metrics.totalBuildingsAffected.toLocaleString()}
          </div>
        </div>

        <div className="bg-green-50 p-4 rounded-lg">
          <div className="flex items-center space-x-2 mb-2">
            <div className="w-5 h-5 bg-green-600 rounded-full"></div>
            <span className="text-sm font-medium text-green-800">Evacuated</span>
          </div>
          <div className="text-2xl font-bold text-green-900">
            {simulationState.metrics.evacuationProgress.toFixed(1)}%
          </div>
        </div>
      </div>

      {/* Timeline Events */}
      {timelineEvents.length > 0 && (
        <div className="border-t pt-6">
          <h4 className="text-sm font-medium text-gray-900 mb-3">Timeline Events</h4>
          <div className="space-y-2 max-h-32 overflow-y-auto">
            {timelineEvents.map((event, index) => (
              <div key={index} className="flex items-center space-x-3 text-sm">
                <div className={`w-2 h-2 rounded-full ${
                  event.severity === 'critical' ? 'bg-red-500' :
                  event.severity === 'high' ? 'bg-orange-500' :
                  event.severity === 'medium' ? 'bg-yellow-500' :
                  'bg-green-500'
                }`}></div>
                <span className="text-gray-600">{formatTime(event.timestamp)}</span>
                <span className="text-gray-900">{event.description}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default SimulationPlayer;
