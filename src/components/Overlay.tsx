'use client';

import { useState } from 'react';
import { useViewerStore } from '@/store/useViewerStore';
import { startMediaPipe } from '@/lib/mediapipe-utils';

export default function Overlay() {
  const isStarted = useViewerStore(state => state.isStarted);
  const showHelp = useViewerStore(state => state.showHelp);
  const [init, setInit] = useState(false);

  const handleStart = async () => {
    // If already started, just close help
    if (isStarted) {
      useViewerStore.getState().setShowHelp(false);
      return;
    }

    if (init) return;
    setInit(true);
    
    // Request permission for orientation if iOS
    if (typeof (DeviceOrientationEvent as any) !== 'undefined' && typeof (DeviceOrientationEvent as any).requestPermission === 'function') {
      try {
        await (DeviceOrientationEvent as any).requestPermission();
      } catch (e) {
        console.warn('Device orientation permission denied');
      }
    }
    
    await startMediaPipe();
    useViewerStore.getState().setStarted(true);
  };

  return (
    <div 
      id="overlay" 
      className={`absolute top-0 left-0 w-full h-full bg-white/80 flex justify-center items-center flex-col z-[999] backdrop-blur-[5px] transition-opacity duration-500 ease-in-out ${showHelp ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
    >
      <div className="info mb-[30px] text-center px-[20px] leading-relaxed">
        <h2 className="text-[var(--color1)] text-2xl m-0 font-bold">How to Use</h2>
        <img src="/img/hdrobotics_guide.svg" className="mx-auto my-[20px]" alt="Guide" />
        <small className="block text-[#666]">
          <span className="material-symbols-outlined">mobile_rotate</span> ROTATE : Gyroscope XYZ Axis Rotation<br/>
          <span className="material-symbols-outlined">ar_on_you</span> ZOOM : Keep Your Face Closer or Farther<br/>
          <span id="guide-shake" className="block mt-1">
            <span className="material-symbols-outlined">vibration</span> RESET : Shake to Reset All Rotations<br/>
          </span>
          <span className="material-symbols-outlined mt-1">error</span> Enable Camera, Motion and Orientation
        </small>
      </div>
      <button 
        id="startBtn" 
        onClick={handleStart}
        className="px-[30px] py-[15px] text-base bg-[var(--color1)] border border-[var(--color5)] rounded-[30px] cursor-pointer font-bold text-white shadow-[0_1px_8px_var(--color2)]"
      >
        {isStarted ? 'CLOSE' : (init ? 'Processing...' : 'START')}
      </button>
    </div>
  );
}
