'use client';

import { useViewerStore } from '@/store/useViewerStore';

export default function StatusPanel() {
  const beta = useViewerStore(state => state.beta);
  const gamma = useViewerStore(state => state.gamma);
  const alpha = useViewerStore(state => state.alpha);
  const zoom = useViewerStore(state => state.currentZoomPercent);
  const jointTelemetry = useViewerStore(state => state.jointTelemetry);
  const lastCollisionPair = useViewerStore(state => state.lastCollisionPair);
  const activePress = useViewerStore(state => state.activePress);

  // 로봇 관절 상태 판별: COLLISION(물리 접촉) > LIMIT(각도 한계 도달) > SAFE(안전)
  const robotStatus: 'SAFE' | 'LIMIT' | 'COLLISION' = (() => {
    if (lastCollisionPair || Object.values(jointTelemetry).some(t => t.isColliding)) {
      return 'COLLISION';
    }
    if (activePress.limitHit || Object.values(jointTelemetry).some(t => t.isLimitReached)) {
      return 'LIMIT';
    }
    return 'SAFE';
  })();

  return (
    <div id="gyro-values" className="absolute bottom-[20px] left-[20px] text-[var(--color-doosan-primary)] text-[0.7rem] p-[10px] pointer-events-none z-[100] w-[300px] rounded-[10px] border border-white/30 shadow-[0_8px_32px_rgba(0,0,0,0.1),_inset_0_1px_0_rgba(255,255,255,0.5)] bg-gradient-to-br from-[rgba(255,240,235,0.3)] via-[rgba(255,255,255,0.2)] to-[rgba(245,235,255,0.3)] backdrop-blur-[10px] backdrop-saturate-[1.2]">
      <span className="panel-section-title text-[var(--color-doosan-gray)] mb-[5px] border-b border-[rgba(180,180,180,0.5)] pb-[5px] block font-bold">ROBOT STATUS</span>
      <div id="gyro-col" className="flex items-center justify-between gap-[5px]">
        <div><span className="label text-[var(--color-doosan-gray)] mr-[2px]">X</span><span id="val-beta">{beta.toFixed(1)}</span>°</div>
        <div><span className="label text-[var(--color-doosan-gray)] mr-[2px]">Y</span><span id="val-gamma">{gamma.toFixed(1)}</span>°</div>
        <div><span className="label text-[var(--color-doosan-gray)] mr-[2px]">Z</span><span id="val-alpha">{alpha.toFixed(1)}</span>°</div>
        <div className="flex items-center">
          <span className="label text-[var(--color-doosan-gray)] mr-[2px]">
            <span className="material-symbols-outlined text-[0.8rem] align-middle">center_focus_strong</span>
          </span>
          <span id="val-zoom">{Math.round(zoom)}</span>%
        </div>
        <div>
          <span
            className={`w-fit px-[6px] py-[1.5px] rounded-[4px] font-bold text-[0.62rem] tracking-wider flex items-center gap-[4px] border transition-all duration-200 ${
              robotStatus === 'COLLISION'
                ? 'bg-status-error/20 text-status-error border-status-error/60'
                : robotStatus === 'LIMIT'
                  ? 'bg-status-warn/20 text-status-warn border-status-warn/60'
                  : 'bg-doosan-primary/20 text-doosan-primary border-doosan-primary/60'
            }`}
          >
            <span
              className={`w-[5px] h-[5px] rounded-full inline-block ${
                robotStatus === 'COLLISION'
                  ? 'bg-status-error shadow-[0_0_6px_var(--color-status-error)]'
                  : robotStatus === 'LIMIT'
                    ? 'bg-status-warn shadow-[0_0_6px_var(--color-status-warn)]'
                    : 'bg-doosan-primary shadow-[0_0_6px_var(--color-doosan-primary)]'
              }`}
            />
            {robotStatus}
          </span>
        </div>
      </div>
    </div>
  );
}
