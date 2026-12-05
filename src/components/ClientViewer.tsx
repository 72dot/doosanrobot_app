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
      
      <div id="copy" className="absolute top-1/2 right-[22px] translate-x-1/2 -translate-y-1/2 -rotate-90 text-[0.7rem] text-[var(--color-doosan-gray)] pointer-events-none whitespace-nowrap">
        © {new Date().getFullYear()} Doosan Robotics
      </div>
      
      <div 
        id="help" 
        className="absolute top-0 right-[20px] h-[60px] flex items-center z-[100]"
      >
        <div className="rotating-border-btn w-[30px] h-[30px] flex items-center justify-center rounded-full">
          <button
            type="button"
            onClick={() => {
              useViewerStore.getState().setShowHelp(true);
            }}
            className="relative z-10 w-[30px] h-[30px] rounded-full bg-[var(--color-doosan-primary)] border border-[var(--color-doosan-light)] text-[1.2rem] font-bold text-white shadow-[0_0_2px_var(--color-doosan-secondary)] flex items-center justify-center cursor-pointer outline-none p-0"
          >
            <span className="material-symbols-outlined !text-[1.2rem] text-[1.2rem] leading-none select-none">question_mark</span>
          </button>
        </div>
      </div>

      {/* Contains actual hidden video and overlay canvas for FaceMesh */}
      <CameraPreview />
    </>
  );
}

export default function ClientViewer({ modelName }: { modelName?: string | null }) {
  return (
    <Suspense fallback={<div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[var(--color-doosan-primary)] font-bold">Loading...</div>}>
      <ViewerContent modelName={modelName} />
    </Suspense>
  );
}
