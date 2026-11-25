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
      className={`absolute top-0 left-0 w-full h-full bg-slate-100/60 flex justify-center items-center flex-col z-[999] backdrop-blur-[5px] backdrop-saturate-0 backdrop-contrast-200 transition-opacity duration-500 ease-in-out ${showHelp ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
    >
      <div className="info mb-[30px] text-center px-[20px] leading-relaxed">
        <h2 className="text-[var(--color1)] text-2xl m-0 font-bold">How to Use</h2>
        <img src="/img/hdrobotics_guide.svg" className="mx-auto my-[20px]" alt="Guide" />
        <small className="block text-[#666]">
          <span className="material-symbols-outlined">mobile_rotate</span> ROTATE : 폰을 상하좌우로 기울여 주세요.<br />
          <span className="material-symbols-outlined">precision_manufacturing</span> JOINT : 관절을 움직이려면, 왼쪽패널 버튼을 눌러 주세요.<br />
          <span className="material-symbols-outlined">ar_on_you</span> ZOOM : 얼굴을 가까이 또는 멀리 해주세요.<br />
          <span className="material-symbols-outlined">vibration</span> RESET : 초기화 하려면, 폰을 흔들어 주세요<br />
          <span className="material-symbols-outlined mt-1">error</span> 카메라, 동작 및 방향 설정을 허용해주세요.
        </small>
      </div>
      <div className="rotating-border-btn">
        <button
          id="startBtn"
          onClick={handleStart}
          className="relative z-10 px-[30px] py-[15px] text-base bg-[var(--color1)] border border-[var(--color5)] rounded-[30px] cursor-pointer font-bold text-white shadow-[0_0_3px_var(--color2)]"
        >
          {isStarted ? 'CLOSE' : (init ? 'Processing...' : 'START')}
        </button>
      </div>
    </div>
  );
}
