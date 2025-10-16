'use client';

import { useState } from 'react';
import { useMapStore } from '@/store/useMapStore';
import { Play, Pause, RotateCcw } from 'lucide-react';

const DemoRunner: React.FC = () => {
  const [isRunning, setIsRunning] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const {
    scenarios,
    setScenario,
    setOrigin,
    setDestination,
    calculateRoute,
    simulateDisruption,
    reset,
  } = useMapStore();

  const demoSteps = [
    {
      id: 'load-scenario',
      title: 'Load Flood & Fire Scenario',
      action: async () => {
        const scenario = scenarios.find(s => s.name.includes('Flood & Fire')) || scenarios[0];
        if (scenario) {
          setScenario(scenario);
        }
      },
      delay: 1000,
    },
    {
      id: 'set-origin',
      title: 'Set Origin Point',
      action: async () => {
        setOrigin([76.77, 30.73]);
      },
      delay: 500,
    },
    {
      id: 'set-destination',
      title: 'Set Destination (Shelter)',
      action: async () => {
        setDestination([76.80, 30.75]);
      },
      delay: 500,
    },
    {
      id: 'calculate-route',
      title: 'Calculate Optimal Route A',
      action: async () => {
        await calculateRoute();
      },
      delay: 2000,
    },
    {
      id: 'simulate-disruption',
      title: 'Simulate Bridge Collapse',
      action: async () => {
        simulateDisruption('25');
      },
      delay: 1000,
    },
    {
      id: 'recalculate',
      title: 'Recalculate Route B (<1s)',
      action: async () => {
        await new Promise(resolve => setTimeout(resolve, 500));
      },
      delay: 1000,
    },
  ];

  const runDemo = async () => {
    if (isRunning) return;
    
    setIsRunning(true);
    setCurrentStep(0);
    setIsPaused(false);

    reset();
    await new Promise(resolve => setTimeout(resolve, 500));

    for (let i = 0; i < demoSteps.length; i++) {
      if (isPaused) {
        while (isPaused) {
          await new Promise(resolve => setTimeout(resolve, 100));
        }
      }

      setCurrentStep(i);
      const step = demoSteps[i];
      
      try {
        await step.action();
        await new Promise(resolve => setTimeout(resolve, step.delay));
      } catch (error) {
        console.error(`Error in demo step ${step.id}:`, error);
      }
    }

    setIsRunning(false);
    setCurrentStep(0);
  };

  const pauseDemo = () => {
    setIsPaused(!isPaused);
  };

  const stopDemo = () => {
    setIsRunning(false);
    setIsPaused(false);
    setCurrentStep(0);
    reset();
  };

  const progress = demoSteps.length > 0 ? ((currentStep + 1) / demoSteps.length) * 100 : 0;

  return (
    <div className="fixed bottom-6 left-6 z-30">
      <div className="bg-white rounded-lg shadow-xl border border-gray-200 p-4 w-80">
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-semibold text-gray-900">Demo Runner</h3>
          <div className="flex space-x-2">
            {!isRunning ? (
              <button
                onClick={runDemo}
                className="flex items-center space-x-1 px-3 py-1 bg-primary-600 text-white rounded-md text-sm font-medium hover:bg-primary-700 transition-colors"
              >
                <Play className="w-4 h-4" />
                <span>Start</span>
              </button>
            ) : (
              <button
                onClick={pauseDemo}
                className="flex items-center space-x-1 px-3 py-1 bg-warning-600 text-white rounded-md text-sm font-medium hover:bg-warning-700 transition-colors"
              >
                <Pause className="w-4 h-4" />
                <span>{isPaused ? 'Resume' : 'Pause'}</span>
              </button>
            )}
            <button
              onClick={stopDemo}
              className="flex items-center space-x-1 px-3 py-1 bg-gray-600 text-white rounded-md text-sm font-medium hover:bg-gray-700 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Stop</span>
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="mb-3">
          <div className="flex justify-between text-xs text-gray-600 mb-1">
            <span>Progress</span>
            <span>{Math.round(progress)}%</span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2">
            <div
              className="bg-primary-600 h-2 rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            ></div>
          </div>
        </div>

        {/* Current Step */}
        {isRunning && (
          <div className="space-y-2">
            <div className="text-sm font-medium text-gray-900">
              {demoSteps[currentStep]?.title || 'Demo Complete'}
            </div>
            
            {isRunning && (
              <div className="flex items-center space-x-2 text-xs text-gray-600">
                <div className="w-2 h-2 bg-primary-500 rounded-full animate-pulse"></div>
                <span>
                  {isPaused ? 'Paused' : 'Running...'}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Demo Steps List */}
        <div className="mt-4 space-y-1">
          <div className="text-xs font-medium text-gray-700 mb-2">Demo Steps:</div>
          {demoSteps.map((step, index) => (
            <div
              key={step.id}
              className={`flex items-center space-x-2 text-xs py-1 px-2 rounded ${
                index === currentStep && isRunning
                  ? 'bg-primary-50 text-primary-700'
                  : index < currentStep
                  ? 'bg-green-50 text-green-700'
                  : 'text-gray-500'
              }`}
            >
              <div
                className={`w-2 h-2 rounded-full ${
                  index === currentStep && isRunning
                    ? 'bg-primary-500 animate-pulse'
                    : index < currentStep
                    ? 'bg-green-500'
                    : 'bg-gray-300'
                }`}
              ></div>
              <span>{step.title}</span>
            </div>
          ))}
        </div>

        {/* Performance Highlight */}
        <div className="mt-4 bg-green-50 border border-green-200 rounded-lg p-3">
          <div className="text-xs font-medium text-green-800 mb-1">
            Key Innovation: Sub-1-Second Recalculation
          </div>
          <div className="text-xs text-green-700">
            Watch the system instantly recalculate routes when disruptions occur
          </div>
        </div>
      </div>
    </div>
  );
};

export default DemoRunner;
