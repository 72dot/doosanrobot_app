'use client';

import { useEffect, useRef } from 'react';
import { useViewerStore } from '@/store/useViewerStore';
import { TextScramble } from '@/lib/text-scramble';
import clsx from 'clsx';

function LogItem({ log }: { log: any }) {
  const labelRef = useRef<HTMLSpanElement>(null);
  const statusRef = useRef<HTMLSpanElement>(null);
  const scramblers = useRef<{ label?: TextScramble; status?: TextScramble }>({});

  useEffect(() => {
    if (labelRef.current && !scramblers.current.label) {
      scramblers.current.label = new TextScramble(labelRef.current);
    }
    if (statusRef.current && !scramblers.current.status) {
      scramblers.current.status = new TextScramble(statusRef.current);
    }

    if (log.label) scramblers.current.label?.setText(log.label);
  }, [log.label]);

  useEffect(() => {
    if (log.status) scramblers.current.status?.setText(log.status);
    if (statusRef.current) {
      statusRef.current.style.color = log.isComplete ? 'var(--color-doosan-primary)' : '';
    }
  }, [log.status, log.isComplete]);

  return (
    <div className="text-[1.2rem] font-bold my-[5px] whitespace-nowrap">
      {/* React 텍스트 노드와 innerHTML 충돌 방지 */}
      <span ref={labelRef} className="inline-block" />
      &nbsp;
      <span ref={statusRef} className="inline-block" />
    </div>
  );
}

export default function Preloader() {
  const isLoadingVisible = useViewerStore(state => state.isLoadingVisible);
  const loadingPercent = useViewerStore(state => state.loadingPercent);
  const loadingLog = useViewerStore(state => state.loadingLog);
  const isErasing = useViewerStore(state => state.isErasing);
  
  const ringRef = useRef<SVGCircleElement>(null);

  useEffect(() => {
    if (ringRef.current) {
      const radius = ringRef.current.r.baseVal.value;
      const circumference = 2 * Math.PI * radius;
      ringRef.current.style.strokeDasharray = `${circumference}`;
      
      const offset = circumference - (loadingPercent / 100) * circumference;
      ringRef.current.style.strokeDashoffset = `${offset}`;
    }
  }, [loadingPercent]);

  const p = Math.floor(Math.min(100, Math.max(0, loadingPercent)));
  const h = Math.floor(p / 100);
  const t = Math.floor((p % 100) / 10);
  const o = p % 10;

  return (
    <div
      id="preloader-overlay"
      className={clsx(
        "absolute top-0 left-0 w-full h-full bg-[var(--color-doosan-bg)] z-[9999] flex-col justify-center items-center transition-opacity duration-300 ease-[cubic-bezier(0.87,0,0.13,1)]",
        isLoadingVisible ? "flex opacity-100" : "flex opacity-0 pointer-events-none"
      )}
    >
      {/* Scale scaling wrapper to reduce entire preloader size to 80% */}
      <div className="relative flex flex-col justify-center items-center scale-80">
        <div
          id="preloader-bg-counter"
          className="absolute inset-0 flex items-center justify-center text-[8rem] font-bold text-[var(--color-doosan-secondary)] z-10 opacity-70 pointer-events-none leading-[1em] glow-triple-text"
        >
          <div className={`ticker-window transition-opacity duration-200 ${h === 0 ? 'opacity-0' : 'opacity-100'}`}>
            <ul className="ticker-strip" style={{ transform: `translateY(-${h}em)` }}><li></li><li>1</li></ul>
          </div>
          <div className={`ticker-window transition-opacity duration-200 ${h === 0 && t === 0 ? 'opacity-0' : 'opacity-100'}`}>
            <ul className="ticker-strip" style={{ transform: `translateY(-${t}em)` }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => <li key={n}>{n}</li>)}
            </ul>
          </div>
          <div className="ticker-window transition-opacity duration-200">
            <ul className="ticker-strip" style={{ transform: `translateY(-${o}em)` }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => <li key={n}>{n}</li>)}
            </ul>
          </div>
          <div className="text-[4rem] h-[1em] flex items-end ml-[0.1em] relative top-[10px] glow-triple-text">%</div>
        </div>

        <div
          id="preloader-log"
          className="absolute inset-0 flex flex-col items-center justify-center text-center z-20 text-[var(--color-doosan-gray)] isolate transform-gpu"
        >
          <div className="w-[300px]">
            {loadingLog.map((log, i) => (
              <LogItem key={i} log={log} />
            ))}
          </div>
        </div>

        <svg id="preloader-svg" viewBox="0 0 440 440" className={clsx("w-[440px] h-[440px] -rotate-90 transition-opacity duration-250 ease-[cubic-bezier(0.87,0,0.13,1)]", isLoadingVisible ? "opacity-100" : "opacity-0")}>
          <circle className="fill-none stroke-none" cx="220" cy="220" r="200" />
          <circle 
            ref={ringRef} 
            className="loader-circle glow-triple transition-[stroke-dashoffset] duration-300 ease-[cubic-bezier(0.87,0,0.13,1)]" 
            cx="220" 
            cy="220" 
            r="200" 
            strokeDasharray="1256.637"
            strokeDashoffset="1256.637"
          />
        </svg>
      </div>
    </div>
  );
}
