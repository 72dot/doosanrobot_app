import { create } from 'zustand';

export interface JointConfig {
  id: string;
  label: string;
  axis: 'x' | 'y' | 'z';
  display?: string;
  limits?: [number, number];
  constraint?: {
    target: string;
    minRef?: { src: [number, number]; dst: [number, number] };
    maxRef?: { src: [number, number]; dst: [number, number] };
  };
}

export interface JointTelemetry {
  id: string;
  label: string;
  axis: 'x' | 'y' | 'z';
  currentDeg: number;
  targetDeg: number;
  baseLimits: [number, number] | null;
  dynamicLimits: [number, number] | null;
  recordedMin: number;
  recordedMax: number;
  isLimitReached: boolean;
  isColliding: boolean;
  collidingWith: string | null;
}

export interface ViewerState {
  // App states
  isStarted: boolean;
  isLoading: boolean;
  isLoadingVisible: boolean;
  loadingPercent: number;
  loadingLog: { label: string; status: string; isComplete: boolean; finalMessage?: string }[];
  loadingText: string;
  isErasing: boolean;
  modelName: string | null;
  configTitle: string;

  // Sensor data for UI HUD
  beta: number;
  gamma: number;
  alpha: number;
  targetZoomPercent: number;
  currentZoomPercent: number;

  // Joints for UI Controls
  joints: JointConfig[];
  logicalTargets: Record<string, number>;
  activePress: { id: string | null; delta: number; limitHit: boolean };
  showHelp: boolean;
  jointTelemetry: Record<string, JointTelemetry>;
  lastCollisionPair: [string, string] | null;
  
  // Engine actions
  setStarted: (started: boolean) => void;
  setShowHelp: (show: boolean) => void;
  setLoading: (loading: boolean, text?: string) => void;
  setIsLoadingVisible: (visible: boolean) => void;
  setLoadingPercent: (pct: number) => void;
  addLoadingLog: (label: string) => void;
  updateLoadingLog: (label: string, isComplete: boolean, finalMessage?: string) => void;
  clearLoadingLog: () => void;
  setErasing: (erasing: boolean) => void;
  setModelInfo: (name: string, title: string) => void;
  updateGyro: (beta: number, gamma: number, alpha: number) => void;
  setTargetZoom: (zoom: number) => void;
  setCurrentZoom: (zoom: number) => void;
  setJoints: (joints: JointConfig[]) => void;
  setLogicalTarget: (id: string, targetDeg: number) => void;
  setActivePress: (id: string | null, delta: number, limitHit?: boolean) => void;
  resetActivePressLimitHit: () => void;
  setJointTelemetry: (telemetry: Record<string, JointTelemetry>) => void;
  setCollisionPair: (pair: [string, string] | null) => void;
}

export const useViewerStore = create<ViewerState>((set, get) => ({
  isStarted: false,
  isLoading: true,
  isLoadingVisible: true,
  loadingPercent: 0,
  loadingLog: [],
  isErasing: false,
  loadingText: 'Loading Assets...',
  modelName: null,
  configTitle: 'EMPTY',

  beta: 0,
  gamma: 0,
  alpha: 0,
  targetZoomPercent: 100,
  currentZoomPercent: 100,

  joints: [],
  logicalTargets: {},
  activePress: { id: null, delta: 0, limitHit: false },
  jointTelemetry: {},
  lastCollisionPair: null,

  showHelp: true,

  setStarted: (started) => set({ isStarted: started, showHelp: !started }),
  setShowHelp: (show) => set({ showHelp: show }),
  setLoading: (loading, text) =>
    set((state) => ({
      isLoading: loading,
      loadingText: text ?? state.loadingText,
      isLoadingVisible: loading, 
    })),
  setIsLoadingVisible: (visible) => set({ isLoadingVisible: visible }),
  setLoadingPercent: (pct) => set({ loadingPercent: Math.min(100, Math.max(0, pct)) }),
  addLoadingLog: (label) => set((state) => ({ 
    loadingLog: [...state.loadingLog, { label, status: 'Loading', isComplete: false }] 
  })),
  updateLoadingLog: (label, isComplete, finalMessage) => set((state) => ({
    loadingLog: state.loadingLog.map(log => 
      log.label === label ? { ...log, isComplete, status: finalMessage ? finalMessage : (isComplete ? 'OK' : 'Loading') } : log
    )
  })),
  clearLoadingLog: () => set({ loadingLog: [] }),
  setErasing: (erasing) => set({ isErasing: erasing }),
  setModelInfo: (name, title) => set({ modelName: name, configTitle: title }),
  updateGyro: (beta, gamma, alpha) => set({ beta, gamma, alpha }),
  setTargetZoom: (zoom) => set({ targetZoomPercent: zoom }),
  setCurrentZoom: (zoom) => set({ currentZoomPercent: zoom }),
  setJoints: (joints) => {
    // Initialize logicalTargets with all joint IDs set to 0
    const logicalTargets: Record<string, number> = {};
    joints.forEach((j) => {
      logicalTargets[j.id] = 0;
    });
    set({ joints, logicalTargets });
  },
  setLogicalTarget: (id, targetDeg) =>
    set((state) => ({
      logicalTargets: {
        ...state.logicalTargets,
        [id]: targetDeg,
      },
    })),
  setActivePress: (id, delta, limitHit = false) =>
    set({ activePress: { id, delta, limitHit } }),
  resetActivePressLimitHit: () =>
    set((state) => ({
      activePress: { ...state.activePress, limitHit: false },
    })),
  setJointTelemetry: (telemetry) => set({ jointTelemetry: telemetry }),
  setCollisionPair: (pair) => set({ lastCollisionPair: pair }),
}));
