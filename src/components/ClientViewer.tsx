'use client';

import { useEffect, useRef, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { threeEngine } from '@/lib/three-engine';
import { useViewerStore } from '@/store/useViewerStore';

import Overlay from './Overlay';
import Header from './Header';
import StatusPanel from './StatusPanel';
import Controls from './Controls';
import CameraPreview from './CameraPreview';
import Preloader from './Preloader';

function ViewerContent({ modelName }: { modelName?: string | null }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const searchParams = useSearchParams();
  const effectiveModelName = modelName || searchParams.get('m') || null;
  const isLoading = useViewerStore(state => state.isLoading);
  const loadingText = useViewerStore(state => state.loadingText);

  useEffect(() => {
    if (canvasRef.current) {
      threeEngine.init(canvasRef.current, effectiveModelName);
      threeEngine.startAnimationLoop();
    }

    return () => {
      threeEngine.stopAnimationLoop();
    };
  }, [effectiveModelName]);

  return (
    <>
      <canvas ref={canvasRef} className="block outline-none" />

      <Preloader />

      <Overlay />
      <Header />
      <Controls />
      <StatusPanel />
      
      <div id="copy" className="absolute top-1/2 right-[22px] translate-x-1/2 -translate-y-1/2 -rotate-90 text-[0.7rem] text-[var(--color4)] pointer-events-none whitespace-nowrap">
        © {new Date().getFullYear()} HD Hyundai Robotics
      </div>
      
      <div 
        id="help" 
        className="absolute top-0 right-[20px] text-[2em] text-[var(--color1)] h-[60px] content-center cursor-pointer"
        onClick={() => {
          useViewerStore.getState().setShowHelp(true);
        }}
      >
        <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>help</span>
      </div>

      {/* Contains actual hidden video and overlay canvas for FaceMesh */}
      <CameraPreview />
    </>
  );
}

export default function ClientViewer({ modelName }: { modelName?: string | null }) {
  return (
    <Suspense fallback={<div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--color1)] font-bold">Loading...</div>}>
      <ViewerContent modelName={modelName} />
    </Suspense>
  );
}
