'use client';

import { useEffect, useRef } from 'react';
import { useViewerStore } from '@/store/useViewerStore';
import { TitleTextScramble } from '@/lib/text-scramble';

export default function Header() {
  const configTitle = useViewerStore(state => state.configTitle);
  const isStarted = useViewerStore(state => state.isStarted);
  const titleRef = useRef<HTMLSpanElement>(null);
  const scramblerRef = useRef<TitleTextScramble | null>(null);

  useEffect(() => {
    if (titleRef.current && !scramblerRef.current) {
      scramblerRef.current = new TitleTextScramble(titleRef.current);
    }
  }, []);

  useEffect(() => {
    if (isStarted && scramblerRef.current) {
      // Start 버튼 클릭시 오버레이 페이드아웃(500ms) 완료 직후 텍스트 애니메이션 시작
      const timer = setTimeout(() => {
        scramblerRef.current?.setText(configTitle);
      }, 500);
      return () => clearTimeout(timer);
    } else if (!isStarted && titleRef.current) {
      // 초기에는 빈 텍스트 상태 대기
      titleRef.current.innerText = '';
    }
  }, [isStarted, configTitle]);

  return (
    <div id="doosan-logo" className="flex items-center absolute top-0 left-[20px] pointer-events-none z-[100] h-[60px]">
      <img src="/img/doosan_logo.svg" className="h-[16px]" alt="Doosan Robotics" />
      <span ref={titleRef} id="model-title" className="m-0 ml-[10px] text-[1.65rem] font-bold text-[var(--color-doosan-primary)] relative top-[2px]"></span>
    </div>
  );
}
