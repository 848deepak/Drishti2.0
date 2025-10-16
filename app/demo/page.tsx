'use client';

import { useEffect } from 'react';
import { useMapStore } from '@/store/useMapStore';
import MapVisualization from '@/components/MapVisualization';
import ControlPanel from '@/components/ControlPanel';
import KPIDashboard from '@/components/KPIDashboard';
import DemoRunner from '@/components/DemoRunner';
import { getRoadSegments, getSafeLocations, getHazardScenarios } from '@/lib/supabase';

export default function DemoPage() {
  const {
    roadSegments,
    safeLocations,
    scenarios,
    setRoadSegments,
    setSafeLocations,
    setScenarios,
    setScenario,
  } = useMapStore();

  useEffect(() => {
    const loadData = async () => {
      try {
        const [segments, locations, hazardScenarios] = await Promise.all([
          getRoadSegments(),
          getSafeLocations(),
          getHazardScenarios(),
        ]);

        setRoadSegments(segments || []);
        setSafeLocations(locations || []);

        if (hazardScenarios && hazardScenarios.length > 0) {
          setScenarios(hazardScenarios);
          setScenario(hazardScenarios[0]);
        } else {
          const demoScenario = {
            id: 'demo-1' as unknown as number,
            name: 'Flood & Fire Scenario Alpha (Demo)',
            description: 'Demo scenario with mock hazard zones for hackathon presentation.',
            affected_segments: {},
            hazard_zones: {
              type: 'FeatureCollection',
              features: [],
            } as any,
          };
          setScenarios([demoScenario as any]);
          setScenario(demoScenario as any);
        }
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };
    loadData();
  }, [setRoadSegments, setSafeLocations, setScenarios, setScenario]);

  return (
    <div className="flex h-screen bg-gray-50">
      <div className="flex-1 relative">
        <MapVisualization />
      </div>
      <div className="w-96 bg-white shadow-lg border-l border-gray-200 flex flex-col">
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Multi-Hazard Evacuation (Demo)</h1>
          <p className="text-sm text-gray-600">AI-driven route optimization for disaster scenarios</p>
        </div>
        <div className="flex-1 overflow-y-auto">
          <ControlPanel />
        </div>
        <div className="p-6 border-t border-gray-200">
          <KPIDashboard />
        </div>
      </div>
      <DemoRunner />
    </div>
  );
}


