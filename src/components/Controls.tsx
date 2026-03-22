'use client';

import { useViewerStore } from '@/store/useViewerStore';
import { threeEngine } from '@/lib/three-engine';
import { triggerHaptic } from '@/lib/haptic-utils';

export default function Controls() {
  const joints = useViewerStore(state => state.joints);
  const logicalTargets = useViewerStore(state => state.logicalTargets);
  const isStarted = useViewerStore(state => state.isStarted);

  const handlePress = (e: React.MouseEvent | React.TouchEvent, id: string, delta: number, disabled: boolean) => {
    e.preventDefault();
    if (disabled) {
      triggerHaptic(50);
      return;
    }
    useViewerStore.getState().resetActivePressLimitHit();
    threeEngine.startMoving(id, delta);
  };

  const handleRelease = (e: React.MouseEvent | React.TouchEvent, id: string) => {
    e.preventDefault();
    threeEngine.stopMoving(id);
  };

  if (joints.length === 0 || !isStarted) return null;

  return (
    <div id="controls-container" className="absolute top-1/2 left-[20px] -translate-y-1/2 z-[101] flex flex-col-reverse gap-[15px] max-h-[50vh] pr-[10px] pointer-events-auto overflow-y-auto controls-container">
      {joints.map((joint) => {
        const currentVal = logicalTargets[joint.id] ?? 0;
        const limits = threeEngine.getDynamicLimits(joint);
        
        let minusDisabled = false;
        let plusDisabled = false;
        
        if (limits) {
          const [min, max] = limits;
          if (currentVal <= min + 0.1) minusDisabled = true;
          if (currentVal >= max - 0.1) plusDisabled = true;
        }

        return (
          <div key={joint.id} className="control-row relative pt-[20px]">
            <div className="ctrl-label absolute top-0 left-[5px] text-[var(--color1)] text-[0.7rem] font-bold pointer-events-none drop-shadow-[0_0_2px_rgba(255,255,255,1)] whitespace-nowrap">
              {joint.label.replace(/_/g, ' ').toUpperCase()}
            </div>
            <div className="control-group flex gap-0 rounded-[10px] border border-white/30 shadow-[0_8px_32px_rgba(0,0,0,0.1),_inset_0_1px_0_rgba(255,255,255,0.5)] bg-gradient-to-br from-[rgba(255,240,235,0.3)] via-[rgba(255,255,255,0.2)] to-[rgba(245,235,255,0.3)] backdrop-blur-[10px] backdrop-saturate-[1.2]">
              <div 
                className={`ctrl-btn w-[30px] h-[30px] text-[var(--color1)] text-[1.2rem] cursor-pointer flex justify-center items-center transition-opacity transition-colors border-r border-[#eee] ${minusDisabled ? 'opacity-30 pointer-events-none' : ''}`}
                onMouseDown={(e) => handlePress(e, joint.id, -1, minusDisabled)}
                onMouseUp={(e) => handleRelease(e, joint.id)}
                onMouseLeave={(e) => handleRelease(e, joint.id)}
                onTouchStart={(e) => handlePress(e, joint.id, -1, minusDisabled)}
                onTouchEnd={(e) => handleRelease(e, joint.id)}
                onTouchCancel={(e) => handleRelease(e, joint.id)}
              >
                <span className="material-symbols-outlined text-[var(--color4)] mt-[-3px]">rotate_right</span>
              </div>
              <div 
                className={`ctrl-btn w-[30px] h-[30px] text-[var(--color1)] text-[1.2rem] cursor-pointer flex justify-center items-center transition-opacity transition-colors border-l border-[#f0f0f0] ${plusDisabled ? 'opacity-30 pointer-events-none' : ''}`}
                onMouseDown={(e) => handlePress(e, joint.id, 1, plusDisabled)}
                onMouseUp={(e) => handleRelease(e, joint.id)}
                onMouseLeave={(e) => handleRelease(e, joint.id)}
                onTouchStart={(e) => handlePress(e, joint.id, 1, plusDisabled)}
                onTouchEnd={(e) => handleRelease(e, joint.id)}
                onTouchCancel={(e) => handleRelease(e, joint.id)}
              >
                <span className="material-symbols-outlined text-[var(--color4)] mt-[-3px]">rotate_left</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
