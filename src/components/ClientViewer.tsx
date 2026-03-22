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

function ViewerContent() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const searchParams = useSearchParams();
  const isLoading = useViewerStore(state => state.isLoading);
  const loadingText = useViewerStore(state => state.loadingText);

  useEffect(() => {
    if (canvasRef.current) {
      const modelParam = searchParams.get('m');
      threeEngine.init(canvasRef.current, modelParam);
      threeEngine.startAnimationLoop();
    }

    return () => {
      threeEngine.stopAnimationLoop();
    };
  }, [searchParams]);

  return (
    <>
      <canvas ref={canvasRef} className="block outline-none" />

      {isLoading && (
        <div id="loading-text" className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--color1)] font-bold z-50">
          {loadingText}
        </div>
      )}

      <Overlay />
      <Header />
      <Controls />
      <StatusPanel />
      
      <div id="copy" className="absolute top-1/2 right-[22px] translate-x-1/2 -translate-y-1/2 -rotate-90 text-[0.7rem] text-[var(--color4)] pointer-events-none whitespace-nowrap">
        © {new Date().getFullYear()} HD Hyundai Robotics
      </div>
      
      <div 
        id="help" 
        className="absolute top-0 right-[20px] text-2xl text-[var(--color1)] h-[60px] content-center cursor-pointer"
        onClick={() => {
          // Reset start state to bring up the guide overlay again
          useViewerStore.getState().setStarted(false);
        }}
      >
        <span className="material-symbols-outlined" style={{ fontVariationSettings: "'FILL' 1" }}>help</span>
      </div>

      {/* Contains actual hidden video and overlay canvas for FaceMesh */}
      <CameraPreview />
    </>
  );
}

export default function ClientViewer() {
  return (
    <Suspense fallback={<div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--color1)] font-bold">Loading...</div>}>
      <ViewerContent />
    </Suspense>
  );
}
