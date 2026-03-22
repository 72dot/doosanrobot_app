'use client';

import { useViewerStore } from '@/store/useViewerStore';

export default function Header() {
  const configTitle = useViewerStore(state => state.configTitle);
  
  return (
    <div id="hdrobotics-logo" className="flex items-center absolute top-0 left-[20px] pointer-events-none z-[100] h-[60px]">
      <img src="/img/hdrobotics_logo.svg" className="h-[30px]" alt="HD Hyundai Robotics" />
      <span id="model-title" className="m-0 ml-[15px] text-2xl font-bold text-[var(--color1)]">{configTitle}</span>
    </div>
  );
}
