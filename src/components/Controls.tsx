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
      // 한계(LIMIT) 도달 상태에서 조작 시 한계 경고 진동
      triggerHaptic([60, 40, 60]);
      return;
    }

    // 다음 이동 방향으로의 충돌(COLLISION) 여부 사전 검사
    const curVal = logicalTargets[id] ?? 0;
    const hitPair = threeEngine.checkLookAheadCollision(id, curVal + delta * 2.0);
    if (hitPair) {
      // 충돌(COLLISION) 상황에서 조작 시 충돌 경고 진동
      triggerHaptic([80, 50, 80]);
      return;
    }

    // 정상 터치 시작 시 가벼운 햅틱 (Android User Activation 활성화 유지)
    triggerHaptic(25);
    useViewerStore.getState().resetActivePressLimitHit();
    threeEngine.startMoving(id, delta);
  };

  const handleRelease = (e: React.MouseEvent | React.TouchEvent, id: string) => {
    e.preventDefault();
    threeEngine.stopMoving(id);
  };

  const visibleJoints = joints.filter((joint) => joint.display !== 'none');

  if (visibleJoints.length === 0 || !isStarted) return null;

  return (
    <div id="controls-container" className="absolute top-1/2 left-[20px] -translate-y-1/2 z-[101] flex flex-col-reverse gap-[15px] max-h-[50vh] pr-[10px] pointer-events-auto controls-container">
      {visibleJoints.map((joint) => {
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
            <div className="ctrl-label absolute top-0 left-[5px] text-primary text-[0.7rem] font-bold pointer-events-none drop-shadow-[0_0_2px_rgba(255,255,255,1)] whitespace-nowrap">
              {joint.label.replace(/_/g, ' ').toUpperCase()}
            </div>
            <div className="control-group flex gap-0 rounded-[10px] border border-white/30 shadow-[0_8px_32px_rgba(0,0,0,0.1),_inset_0_1px_0_rgba(255,255,255,0.5)] bg-gradient-to-br from-[rgba(255,240,235,0.3)] via-[rgba(255,255,255,0.2)] to-[rgba(245,235,255,0.3)] backdrop-blur-[10px] backdrop-saturate-[1.2]">
              <div 
                className={`ctrl-btn w-[30px] h-[30px] text-primary text-[1.2rem] cursor-pointer flex justify-center items-center transition-opacity transition-colors border-r border-border-subtle ${minusDisabled ? 'opacity-30 cursor-not-allowed' : ''}`}
                onMouseDown={(e) => handlePress(e, joint.id, -1, minusDisabled)}
                onMouseUp={(e) => handleRelease(e, joint.id)}
                onMouseLeave={(e) => handleRelease(e, joint.id)}
                onTouchStart={(e) => handlePress(e, joint.id, -1, minusDisabled)}
                onTouchEnd={(e) => handleRelease(e, joint.id)}
                onTouchCancel={(e) => handleRelease(e, joint.id)}
              >
                <span className="material-symbols-outlined text-gray mt-[-3px]">rotate_right</span>
              </div>
              <div 
                className={`ctrl-btn w-[30px] h-[30px] text-primary text-[1.2rem] cursor-pointer flex justify-center items-center transition-opacity transition-colors border-l border-border-subtle ${plusDisabled ? 'opacity-30 cursor-not-allowed' : ''}`}
                onMouseDown={(e) => handlePress(e, joint.id, 1, plusDisabled)}
                onMouseUp={(e) => handleRelease(e, joint.id)}
                onMouseLeave={(e) => handleRelease(e, joint.id)}
                onTouchStart={(e) => handlePress(e, joint.id, 1, plusDisabled)}
                onTouchEnd={(e) => handleRelease(e, joint.id)}
                onTouchCancel={(e) => handleRelease(e, joint.id)}
              >
                <span className="material-symbols-outlined text-gray mt-[-3px]">rotate_left</span>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
