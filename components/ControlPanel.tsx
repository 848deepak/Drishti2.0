'use client';

import { useState } from 'react';
import { useMapStore } from '@/store/useMapStore';
import { Play, MapPin, Target, Calculator, Zap } from 'lucide-react';

const ControlPanel: React.FC = () => {
  const {
    scenarios,
    selectedScenario,
    origin,
    destination,
    isCalculating,
    setScenario,
    calculateRoute,
    simulateDisruption,
    reset,
  } = useMapStore();

  const [selectedScenarioId, setSelectedScenarioId] = useState<string>('');

  const handleScenarioSelect = (scenarioId: string) => {
    const scenario = scenarios.find(s => s.id.toString() === scenarioId);
    if (scenario) {
      setScenario(scenario);
      setSelectedScenarioId(scenarioId);
    }
  };

  const handleCalculateRoute = async () => {
    if (!origin || !destination) {
      alert('Please select both origin and destination points on the map');
      return;
    }
    await calculateRoute();
  };

  const handleSimulateDisruption = () => {
    // For demo purposes, simulate blocking a random segment
    const randomSegmentId = Math.floor(Math.random() * 50) + 1; // Assuming 50 segments
    simulateDisruption(randomSegmentId.toString());
  };

  const canCalculateRoute = origin && destination && selectedScenario && !isCalculating;

  return (
    <div className="p-4 sm:p-6 space-y-4 sm:space-y-6">
      {/* Scenario Selection */}
      <div className="space-y-3">
        <h3 className="text-lg sm:text-xl font-semibold text-slate-900 flex items-center">
          <MapPin className="w-5 h-5 mr-2 text-red-600" />
          Hazard Scenario
        </h3>
        <select
          value={selectedScenarioId}
          onChange={(e) => handleScenarioSelect(e.target.value)}
          className="w-full p-3 sm:p-4 border border-slate-300 rounded-xl focus:ring-2 focus:ring-red-500 focus:border-transparent transition-all duration-200 bg-white text-slate-900 font-medium"
        >
          <option value="">Select a scenario...</option>
          {scenarios.map((scenario) => (
            <option key={scenario.id} value={scenario.id.toString()}>
              {scenario.name}
            </option>
          ))}
        </select>
        {selectedScenario && (
          <div className="card-mobile bg-gradient-to-br from-red-50 to-orange-50 border-red-200">
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {selectedScenario.description}
            </p>
          </div>
        )}
      </div>

      {/* Origin & Destination Status */}
      <div className="space-y-3">
        <h3 className="text-lg sm:text-xl font-semibold text-slate-900 flex items-center">
          <Target className="w-5 h-5 mr-2 text-blue-600" />
          Route Points
        </h3>
        
        <div className="space-y-3">
          <div className="flex items-center space-x-3 p-3 bg-slate-50 rounded-xl">
            <div className={`w-4 h-4 rounded-full ${origin ? 'bg-blue-500' : 'bg-slate-300'} transition-colors duration-200`}></div>
            <span className="text-sm sm:text-base text-slate-700 font-medium">
              Origin: {origin ? 'Selected' : 'Click on map to select'}
            </span>
          </div>
          <div className="flex items-center space-x-3 p-3 bg-slate-50 rounded-xl">
            <div className={`w-4 h-4 rounded-full ${destination ? 'bg-red-500' : 'bg-slate-300'} transition-colors duration-200`}></div>
            <span className="text-sm sm:text-base text-slate-700 font-medium">
              Destination: {destination ? 'Selected' : 'Click on map to select'}
            </span>
          </div>
        </div>

        <p className="text-xs sm:text-sm text-slate-500 bg-blue-50 p-3 rounded-xl">
          Click on the map to select origin (blue) and destination (red) points
        </p>
      </div>

      {/* Action Buttons */}
      <div className="space-y-3">
        <button
          onClick={handleCalculateRoute}
          disabled={!canCalculateRoute}
          className={`btn-mobile w-full flex items-center justify-center space-x-2 py-3 sm:py-4 px-4 sm:px-6 rounded-xl font-semibold transition-all duration-200 ${
            canCalculateRoute
              ? 'btn-primary hover:scale-105 active:scale-95'
              : 'bg-slate-300 text-slate-500 cursor-not-allowed'
          }`}
        >
          {isCalculating ? (
            <>
              <div className="loading-spinner"></div>
              <span>Calculating...</span>
            </>
          ) : (
            <>
              <Calculator className="w-5 h-5" />
              <span>Calculate Optimal Route</span>
            </>
          )}
        </button>

        <button
          onClick={handleSimulateDisruption}
          disabled={!selectedScenario}
          className={`btn-mobile w-full flex items-center justify-center space-x-2 py-3 sm:py-4 px-4 sm:px-6 rounded-xl font-semibold transition-all duration-200 ${
            selectedScenario
              ? 'btn-danger hover:scale-105 active:scale-95'
              : 'bg-slate-300 text-slate-500 cursor-not-allowed'
          }`}
        >
          <Zap className="w-5 h-5" />
          <span>Simulate Disruption</span>
        </button>

        <button
          onClick={reset}
          className="btn-mobile w-full flex items-center justify-center space-x-2 py-3 sm:py-4 px-4 sm:px-6 rounded-xl font-semibold btn-secondary hover:scale-105 active:scale-95"
        >
          <span>Reset All</span>
        </button>
      </div>

      {/* Demo Instructions */}
      <div className="card-mobile bg-gradient-to-br from-blue-50 to-indigo-50 border-blue-200">
        <h4 className="font-semibold text-blue-900 mb-3 flex items-center">
          <Play className="w-4 h-4 mr-2" />
          Demo Instructions
        </h4>
        <ol className="text-sm sm:text-base text-blue-800 space-y-2">
          <li className="flex items-start space-x-2">
            <span className="bg-blue-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">1</span>
            <span>Select a hazard scenario</span>
          </li>
          <li className="flex items-start space-x-2">
            <span className="bg-blue-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">2</span>
            <span>Click on map to set origin and destination</span>
          </li>
          <li className="flex items-start space-x-2">
            <span className="bg-blue-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">3</span>
            <span>Click &quot;Calculate Optimal Route&quot;</span>
          </li>
          <li className="flex items-start space-x-2">
            <span className="bg-blue-600 text-white rounded-full w-5 h-5 flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">4</span>
            <span>Click &quot;Simulate Disruption&quot; to see real-time recalculation</span>
          </li>
        </ol>
      </div>

      {/* Performance Indicator */}
      {isCalculating && (
        <div className="card-mobile bg-gradient-to-br from-emerald-50 to-green-50 border-emerald-200">
          <div className="flex items-center space-x-3">
            <div className="loading-spinner"></div>
            <span className="text-sm sm:text-base text-emerald-800 font-semibold">
              Optimizing route with DRTCCR algorithm...
            </span>
          </div>
          <p className="text-xs sm:text-sm text-emerald-700 mt-2 bg-emerald-100 p-2 rounded-lg">
            Target: &lt;1 second recalculation time
          </p>
        </div>
      )}
    </div>
  );
};

export default ControlPanel;
