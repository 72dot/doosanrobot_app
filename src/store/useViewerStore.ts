import { create } from 'zustand';

export interface JointConfig {
  id: string;
  label: string;
  axis: 'x' | 'y' | 'z';
  limits?: [number, number];
  constraint?: {
    target: string;
    minRef?: { src: [number, number]; dst: [number, number] };
    maxRef?: { src: [number, number]; dst: [number, number] };
  };
}

export interface ViewerState {
  // App states
  isStarted: boolean;
  isLoading: boolean;
  loadingText: string;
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
  
  // Engine actions
  setStarted: (started: boolean) => void;
  setShowHelp: (show: boolean) => void;
  setLoading: (loading: boolean, text?: string) => void;
  setModelInfo: (name: string, title: string) => void;
  updateGyro: (beta: number, gamma: number, alpha: number) => void;
  setTargetZoom: (zoom: number) => void;
  setCurrentZoom: (zoom: number) => void;
  setJoints: (joints: JointConfig[]) => void;
  setLogicalTarget: (id: string, targetDeg: number) => void;
  setActivePress: (id: string | null, delta: number, limitHit?: boolean) => void;
  resetActivePressLimitHit: () => void;
}

export const useViewerStore = create<ViewerState>((set, get) => ({
  isStarted: false,
  isLoading: true,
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

  showHelp: true,

  setStarted: (started) => set({ isStarted: started, showHelp: !started }),
  setShowHelp: (show) => set({ showHelp: show }),
  setLoading: (loading, text) =>
    set((state) => ({
      isLoading: loading,
      loadingText: text ?? state.loadingText,
    })),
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
}));
