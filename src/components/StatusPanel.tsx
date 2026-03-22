'use client';

import { useViewerStore } from '@/store/useViewerStore';

export default function StatusPanel() {
  const beta = useViewerStore(state => state.beta);
  const gamma = useViewerStore(state => state.gamma);
  const alpha = useViewerStore(state => state.alpha);
  const zoom = useViewerStore(state => state.currentZoomPercent);

  return (
    <div id="gyro-values" className="absolute bottom-[20px] left-[20px] text-[var(--color1)] text-[0.7rem] p-[10px] pointer-events-none z-[100] w-[220px] rounded-[10px] border border-white/30 shadow-[0_8px_32px_rgba(0,0,0,0.1),_inset_0_1px_0_rgba(255,255,255,0.5)] bg-gradient-to-br from-[rgba(255,240,235,0.3)] via-[rgba(255,255,255,0.2)] to-[rgba(245,235,255,0.3)] backdrop-blur-[10px] backdrop-saturate-[1.2]">
      <span className="panel-section-title text-[var(--color4)] mb-[5px] border-b border-[rgba(180,180,180,0.5)] pb-[5px] block">PRODUCT VIEWER STATUS</span>
      <div id="gyro-col" className="grid grid-cols-4 gap-[5px]">
        <div><span className="label text-[var(--color4)] mr-[2px]">X</span><span id="val-beta">{beta.toFixed(1)}</span>°</div>
        <div><span className="label text-[var(--color4)] mr-[2px]">Y</span><span id="val-gamma">{gamma.toFixed(1)}</span>°</div>
        <div><span className="label text-[var(--color4)] mr-[2px]">Z</span><span id="val-alpha">{alpha.toFixed(1)}</span>°</div>
        <div>
          <span className="label text-[var(--color4)] mr-[2px]">
            <span className="material-symbols-outlined text-[0.8rem] align-middle">center_focus_strong</span>
          </span>
          <span id="val-zoom">{Math.round(zoom)}</span>%
        </div>
      </div>
    </div>
  );
}
