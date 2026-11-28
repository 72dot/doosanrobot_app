'use client';

import { useState } from 'react';
import { useViewerStore } from '@/store/useViewerStore';
import { startMediaPipe } from '@/lib/mediapipe-utils';

interface GuideItem {
  icon: string;
  label: string;
  desc: string;
}

const GUIDE_ITEMS: GuideItem[] = [
  {
    icon: 'mobile_rotate',
    label: 'ROTATE',
    desc: '폰을 상하좌우로 기울여 주세요.',
  },
  {
    icon: 'precision_manufacturing',
    label: 'JOINT',
    desc: '왼쪽 패널 버튼으로 관절을 움직여 주세요.',
  },
  {
    icon: 'ar_on_you',
    label: 'ZOOM',
    desc: '얼굴을 가까이 또는 멀리 해주세요.',
  },
  {
    icon: 'vibration',
    label: 'RESET',
    desc: '초기화하려면 폰을 흔들어 주세요.',
  },
];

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
      className={`absolute inset-0 w-full h-full bg-gradient-to-br from-[rgba(255,240,235,0.3)] via-[rgba(255,255,255,0.2)] to-[rgba(245,235,255,0.3)] flex justify-center items-center flex-col px-4 py-6 z-[999] backdrop-blur-[5px] backdrop-saturate-0 backdrop-contrast-200 transition-opacity duration-500 ease-in-out ${showHelp ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
    >
      <div className="w-full max-w-[390px] flex flex-col items-center gap-4">
        {/* Top Widget Header */}
        <header className="w-full flex items-center gap-3 px-1">
          <div className="w-11 h-11 rounded-2xl bg-white/95 border-white/30 shadow-[0_8px_32px_rgba(0,0,0,0.1),_inset_0_1px_0_rgba(255,255,255,0.5)] flex items-center justify-center text-hd-primary shrink-0">
            <span className="material-symbols-outlined !text-[2rem] font-semibold leading-none">question_mark</span>
          </div>
          <div className="flex flex-col text-left min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-2xl font-black tracking-tight text-hd-blue leading-none">How to Use</h2>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold tracking-wider uppercase bg-hd-primary/10 text-hd-primary shrink-0">
                User Guide
              </span>
            </div>
            <p className="text-[11px] text-hd-gray font-medium mt-1 truncate">
              HD Hyundai Robotics : Gyro Interaction
            </p>
          </div>
        </header>

        {/* Main Widget Card */}
        <section
          aria-label="조작 가이드"
          className="w-full bg-white/95 rounded-[26px] p-4 border-white/30 shadow-[0_8px_32px_rgba(0,0,0,0.1),_inset_0_1px_0_rgba(255,255,255,0.5)] flex flex-col gap-2"
        >
          {GUIDE_ITEMS.map((item) => (
            <div
              key={item.label}
              className="bg-surface-muted hover:bg-surface-muted-hover transition-colors rounded-2xl px-3.5 py-2.5 flex items-center gap-3 shadow-xs"
            >
              <div className="w-9 h-9 rounded-xl bg-hd-primary border border-border-subtle flex items-center justify-center text-white shrink-0 shadow-xs">
                <span className="material-symbols-outlined text-[20px] leading-none">{item.icon}</span>
              </div>
              <div className="flex flex-col text-left min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-hd-primary shrink-0" />
                  <span className="text-[11px] font-black tracking-wider text-ink-dark uppercase">
                    {item.label}
                  </span>
                </div>
                <p className="text-xs font-medium text-hd-gray leading-snug break-keep mt-0.5">
                  {item.desc}
                </p>
              </div>
            </div>
          ))}

          {/* Permission Notice */}
          <div className="mt-1 bg-hd-primary/10 border border-hd-primary/20 rounded-xl px-3 py-2 flex items-center gap-2 text-hd-primary-deep">
            <span className="material-symbols-outlined text-[18px] text-hd-primary shrink-0 leading-none">error</span>
            <span className="text-[11px] font-semibold leading-snug break-keep">
              카메라, 동작 및 방향 설정을 허용해주세요.
            </span>
          </div>
        </section>

        {/* Bottom Action Button (START / CLOSE) */}
        <div className="rotating-border-btn mt-1">
          <button
            id="startBtn"
            onClick={handleStart}
            className="relative z-10 px-[30px] py-[15px] text-base bg-hd-primary border border-hd-light rounded-[30px] cursor-pointer font-bold text-white shadow-[0_0_3px_var(--color-hd-secondary)]"
          >
            {isStarted ? 'CLOSE' : (init ? 'Processing...' : 'START')}
          </button>
        </div>
      </div>
    </div>
  );
}
