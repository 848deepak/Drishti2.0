/**
 * Web Worker Manager for Simulation Calculations
 * 
 * Manages Web Worker instances for computationally intensive simulation tasks,
 * providing a clean API for offloading calculations to background threads.
 */

// ===== WORKER MESSAGE TYPES =====

export interface WorkerTask {
  id: string;
  type: 'CALCULATE_FIRE_SPREAD' | 'CALCULATE_FLOOD_EXPANSION' | 'CALCULATE_EARTHQUAKE_AFTERSHOCKS' | 'OPTIMIZE_TILE_LOOKUPS' | 'BATCH_PROCESS';
  payload: any;
  priority: number;
  timeout?: number;
}

export interface WorkerResult {
  taskId: string;
  result: any;
  processingTime: number;
  success: boolean;
  error?: string;
}

export interface WorkerProgress {
  taskId: string;
  progress: number;
  stage: string;
}

// ===== WORKER MANAGER CLASS =====

export class WorkerManager {
  private workers: Worker[] = [];
  private taskQueue: WorkerTask[] = [];
  private activeTasks = new Map<string, {
    worker: Worker;
    task: WorkerTask;
    startTime: number;
    timeout?: NodeJS.Timeout;
  }>();
  private maxWorkers: number;
  private maxQueueSize: number;
  private taskIdCounter = 0;

  constructor(maxWorkers: number = 4, maxQueueSize: number = 100) {
    this.maxWorkers = maxWorkers;
    this.maxQueueSize = maxQueueSize;
    this.initializeWorkers();
  }

  // ===== WORKER INITIALIZATION =====

  private initializeWorkers(): void {
    for (let i = 0; i < this.maxWorkers; i++) {
      this.createWorker();
    }
  }

  private createWorker(): Worker {
    // Create worker from the simulation-worker.ts file
    const worker = new Worker('/lib/simulation-worker.js', {
      type: 'module'
    });

    worker.onmessage = (event) => {
      this.handleWorkerMessage(event);
    };

    worker.onerror = (error) => {
      console.error('[WorkerManager] Worker error:', error);
      this.handleWorkerError(worker, new Error(error.message || 'Worker error'));
    };

    this.workers.push(worker);
    return worker;
  }

  // ===== TASK MANAGEMENT =====

  /**
   * Submit a task to the worker pool
   */
  async submitTask(
    type: WorkerTask['type'],
    payload: any,
    priority: number = 0,
    timeout?: number
  ): Promise<WorkerResult> {
    const taskId = this.generateTaskId();
    const task: WorkerTask = {
      id: taskId,
      type,
      payload,
      priority,
      timeout
    };

    return new Promise((resolve, reject) => {
      // Check queue size
      if (this.taskQueue.length >= this.maxQueueSize) {
        reject(new Error('Task queue is full'));
        return;
      }

      // Add task to queue
      this.taskQueue.push(task);
      this.taskQueue.sort((a, b) => b.priority - a.priority);

      // Store resolve/reject for later
      (task as any).resolve = resolve;
      (task as any).reject = reject;

      // Process queue
      this.processQueue();
    });
  }

  /**
   * Submit multiple tasks for batch processing
   */
  async submitBatchTasks(
    tasks: Array<{
      type: WorkerTask['type'];
      payload: any;
      priority?: number;
    }>
  ): Promise<WorkerResult[]> {
    const batchId = this.generateTaskId();
    const batchPayload = {
      operations: tasks.map((task, index) => ({
        type: task.type,
        input: task.payload,
        priority: task.priority || 0,
        index
      })),
      maxConcurrency: Math.min(this.maxWorkers, tasks.length)
    };

    const result = await this.submitTask('BATCH_PROCESS', batchPayload, 10);
    
    // Transform batch result to individual results
    return result.result.results.map((item: any) => ({
      taskId: `${batchId}_${item.operationIndex}`,
      result: item.result,
      processingTime: item.processingTime,
      success: true
    }));
  }

  /**
   * Cancel a task
   */
  cancelTask(taskId: string): boolean {
    // Remove from queue
    const queueIndex = this.taskQueue.findIndex(task => task.id === taskId);
    if (queueIndex !== -1) {
      const task = this.taskQueue.splice(queueIndex, 1)[0];
      (task as any).reject(new Error('Task cancelled'));
      return true;
    }

    // Cancel active task
    const activeTask = this.activeTasks.get(taskId);
    if (activeTask) {
      activeTask.worker.terminate();
      this.activeTasks.delete(taskId);
      
      // Create new worker to replace terminated one
      this.createWorker();
      
      return true;
    }

    return false;
  }

  // ===== QUEUE PROCESSING =====

  private processQueue(): void {
    while (this.taskQueue.length > 0 && this.activeTasks.size < this.maxWorkers) {
      const task = this.taskQueue.shift();
      if (!task) break;

      this.executeTask(task);
    }
  }

  private executeTask(task: WorkerTask): void {
    const availableWorker = this.workers.find(worker => 
      !Array.from(this.activeTasks.values()).some(active => active.worker === worker)
    );

    if (!availableWorker) {
      // No available workers, put task back in queue
      this.taskQueue.unshift(task);
      return;
    }

    // Set up timeout if specified
    let timeout: NodeJS.Timeout | undefined;
    if (task.timeout) {
      timeout = setTimeout(() => {
        this.handleTaskTimeout(task.id);
      }, task.timeout);
    }

    // Store active task
    this.activeTasks.set(task.id, {
      worker: availableWorker,
      task,
      startTime: performance.now(),
      timeout
    });

    // Send task to worker
    availableWorker.postMessage({
      type: task.type,
      payload: task.payload,
      requestId: task.id
    });
  }

  // ===== MESSAGE HANDLING =====

  private handleWorkerMessage(event: MessageEvent): void {
    const { type, payload, requestId } = event.data;
    const activeTask = this.activeTasks.get(requestId);

    if (!activeTask) {
      console.warn('[WorkerManager] Received message for unknown task:', requestId);
      return;
    }

    const { task, startTime, timeout } = activeTask;
    const processingTime = performance.now() - startTime;

    // Clear timeout
    if (timeout) {
      clearTimeout(timeout);
    }

    // Remove from active tasks
    this.activeTasks.delete(requestId);

    // Handle result
    if (type === 'CALCULATION_COMPLETE') {
      const result: WorkerResult = {
        taskId: task.id,
        result: payload,
        processingTime,
        success: true
      };

      (task as any).resolve(result);
    } else if (type === 'ERROR') {
      const result: WorkerResult = {
        taskId: task.id,
        result: null,
        processingTime,
        success: false,
        error: payload.error
      };

      (task as any).reject(result);
    } else if (type === 'PROGRESS_UPDATE') {
      // Handle progress updates
      this.handleTaskProgress(task.id, payload.progress);
    }

    // Process next task in queue
    this.processQueue();
  }

  private handleWorkerError(worker: Worker, error: Error): void {
    // Find and handle the task that was running on this worker
    const activeTask = Array.from(this.activeTasks.values()).find(
      active => active.worker === worker
    );

    if (activeTask) {
      const { task, timeout } = activeTask;
      
      if (timeout) {
        clearTimeout(timeout);
      }

      this.activeTasks.delete(task.id);

      const result: WorkerResult = {
        taskId: task.id,
        result: null,
        processingTime: performance.now() - activeTask.startTime,
        success: false,
        error: error.message
      };

      (task as any).reject(result);
    }

    // Remove failed worker and create new one
    const workerIndex = this.workers.indexOf(worker);
    if (workerIndex !== -1) {
      this.workers.splice(workerIndex, 1);
      this.createWorker();
    }

    // Process queue
    this.processQueue();
  }

  private handleTaskTimeout(taskId: string): void {
    const activeTask = this.activeTasks.get(taskId);
    if (!activeTask) return;

    const { task, worker } = activeTask;
    
    // Terminate worker
    worker.terminate();
    this.activeTasks.delete(taskId);

    // Create new worker
    this.createWorker();

    // Reject task
    const result: WorkerResult = {
      taskId: task.id,
      result: null,
      processingTime: performance.now() - activeTask.startTime,
      success: false,
      error: 'Task timeout'
    };

    (task as any).reject(result);

    // Process queue
    this.processQueue();
  }

  private handleTaskProgress(taskId: string, progress: number): void {
    // Emit progress event (could be used for UI updates)
    console.log(`[WorkerManager] Task ${taskId} progress: ${progress}%`);
  }

  // ===== UTILITY METHODS =====

  private generateTaskId(): string {
    return `task_${++this.taskIdCounter}_${Date.now()}`;
  }

  /**
   * Get current worker pool status
   */
  getStatus(): {
    activeWorkers: number;
    queuedTasks: number;
    activeTasks: number;
    totalWorkers: number;
  } {
    return {
      activeWorkers: this.activeTasks.size,
      queuedTasks: this.taskQueue.length,
      activeTasks: this.activeTasks.size,
      totalWorkers: this.workers.length
    };
  }

  /**
   * Get performance metrics
   */
  getMetrics(): {
    averageProcessingTime: number;
    tasksCompleted: number;
    tasksFailed: number;
    queueUtilization: number;
  } {
    // This would track metrics over time
    return {
      averageProcessingTime: 0,
      tasksCompleted: 0,
      tasksFailed: 0,
      queueUtilization: this.taskQueue.length / this.maxQueueSize
    };
  }

  /**
   * Cleanup all workers
   */
  cleanup(): void {
    // Cancel all active tasks
    for (const [taskId, activeTask] of this.activeTasks) {
      if (activeTask.timeout) {
        clearTimeout(activeTask.timeout);
      }
      activeTask.worker.terminate();
    }

    // Clear queue
    for (const task of this.taskQueue) {
      (task as any).reject(new Error('Worker manager cleanup'));
    }

    // Clear arrays
    this.activeTasks.clear();
    this.taskQueue.length = 0;
    this.workers.length = 0;
  }
}

// ===== SIMULATION WORKER INTEGRATION =====

export class SimulationWorkerManager extends WorkerManager {
  /**
   * Calculate fire spread using Web Worker
   */
  async calculateFireSpread(input: {
    origin: { lat: number; lng: number };
    windSpeed: number;
    windDirection: number;
    humidity: number;
    temperature: number;
    fuelType: string;
    timeElapsed: number;
    terrain: {
      elevation: number;
      slope: number;
      aspect: number;
    };
  }): Promise<WorkerResult> {
    return this.submitTask('CALCULATE_FIRE_SPREAD', input, 5, 30000);
  }

  /**
   * Calculate flood expansion using Web Worker
   */
  async calculateFloodExpansion(input: {
    origin: { lat: number; lng: number };
    rainfallIntensity: number;
    timeElapsed: number;
    terrain: {
      elevation: number;
      slope: number;
      drainageCapacity: number;
    };
    existingWaterLevel: number;
  }): Promise<WorkerResult> {
    return this.submitTask('CALCULATE_FLOOD_EXPANSION', input, 5, 30000);
  }

  /**
   * Calculate earthquake aftershocks using Web Worker
   */
  async calculateEarthquakeAftershocks(input: {
    mainshockMagnitude: number;
    timeElapsed: number;
    epicenter: { lat: number; lng: number };
    buildingDensity: number;
    soilType: string;
  }): Promise<WorkerResult> {
    return this.submitTask('CALCULATE_EARTHQUAKE_AFTERSHOCKS', input, 5, 30000);
  }

  /**
   * Optimize tile lookups using Web Worker
   */
  async optimizeTileLookups(input: {
    centerLat: number;
    centerLng: number;
    radiusKm: number;
    resolution: number;
  }): Promise<WorkerResult> {
    return this.submitTask('OPTIMIZE_TILE_LOOKUPS', input, 3, 15000);
  }

  /**
   * Process multiple simulation calculations in parallel
   */
  async processSimulationBatch(calculations: Array<{
    type: 'fire_spread' | 'flood_expansion' | 'earthquake_aftershock';
    input: any;
    priority?: number;
  }>): Promise<WorkerResult[]> {
    const tasks = calculations.map(calc => ({
      type: calc.type as WorkerTask['type'],
      payload: calc.input,
      priority: calc.priority
    }));
    return this.submitBatchTasks(tasks);
  }
}

// ===== SINGLETON INSTANCE =====

export const simulationWorkerManager = new SimulationWorkerManager(4, 100);

// ===== PERFORMANCE MONITORING =====

export class WorkerPerformanceMonitor {
  private metrics = {
    tasksCompleted: 0,
    tasksFailed: 0,
    totalProcessingTime: 0,
    averageProcessingTime: 0,
    peakQueueSize: 0,
    peakActiveTasks: 0
  };

  private startTime = Date.now();

  recordTaskCompletion(processingTime: number, success: boolean): void {
    if (success) {
      this.metrics.tasksCompleted++;
    } else {
      this.metrics.tasksFailed++;
    }

    this.metrics.totalProcessingTime += processingTime;
    this.metrics.averageProcessingTime = 
      this.metrics.totalProcessingTime / (this.metrics.tasksCompleted + this.metrics.tasksFailed);
  }

  recordQueueMetrics(queueSize: number, activeTasks: number): void {
    this.metrics.peakQueueSize = Math.max(this.metrics.peakQueueSize, queueSize);
    this.metrics.peakActiveTasks = Math.max(this.metrics.peakActiveTasks, activeTasks);
  }

  getMetrics(): typeof this.metrics & {
    uptime: number;
    tasksPerSecond: number;
    successRate: number;
  } {
    const uptime = (Date.now() - this.startTime) / 1000;
    const totalTasks = this.metrics.tasksCompleted + this.metrics.tasksFailed;
    
    return {
      ...this.metrics,
      uptime,
      tasksPerSecond: totalTasks / uptime,
      successRate: this.metrics.tasksCompleted / totalTasks
    };
  }

  reset(): void {
    this.metrics = {
      tasksCompleted: 0,
      tasksFailed: 0,
      totalProcessingTime: 0,
      averageProcessingTime: 0,
      peakQueueSize: 0,
      peakActiveTasks: 0
    };
    this.startTime = Date.now();
  }
}

export const workerPerformanceMonitor = new WorkerPerformanceMonitor();
