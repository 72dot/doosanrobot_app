# 프리로더 서브픽셀 1px 화이트 라인 디버그 및 글로우 최적화 계획서

해당 반투명 화이트 라인은 DOM 요소나 CSS `border`/`underline`이 아니라 **브라우저 GPU 컴포지팅(Compositing) 단계에서 발생하는 1px 서브픽셀 리페인트 이음새(Seam) 현상**입니다.

---

### 원인 분석

`Preloader.tsx`, `globals.css`, `text-scramble.ts`의 렌더링 조건이 겹치면서 `Robot Parts` 하단 경계선(Dirty Rect)에 배경색(`#ffffff`)이 미세하게 비쳐 나오는 현상이 발생했습니다.

1. **비정수 배율(`scale-80`) + `translate(-50%, -50%)`의 서브픽셀 좌표 발생**
- 최상위 래퍼에 `scale-80`(`0.8`배)이 걸려 있고, 내부의 `#preloader-bg-counter`와 `#preloader-log`가 `top-1/2 -translate-y-1/2`로 중앙 정렬되어 있습니다.
- 이 조합은 요소의 하단 경계를 소수점 픽셀(예: `33.36px`)에 걸치게 만듭니다.

2. **오프스크린 필터 버퍼(`glow-triple`) 위에서의 동시 애니메이션**
- 뒷면 카운터(`#preloader-bg-counter`, `z-10`)에 `filter: drop-shadow(...)` 3중첩(`.glow-triple`)과 `opacity-70`이 적용되어 있어 브라우저가 매 프레임 별도의 오프스크린 렌더 버퍼를 생성합니다.

3. **매 프레임 스택 컨텍스트를 생성/파괴하는 `TextScramble`의 `opacity: 0.4`**
- `text-scramble.ts`는 스크램블 문자를 `<span style="color:var(--color2); opacity:0.4;">`로 감싸 `requestAnimationFrame`마다 `innerHTML`을 덮어씁니다.
- `opacity < 1`은 새로운 Stacking Context와 알파 컴포지팅 레이어를 강제하므로, `scale-80` + `drop-shadow` 버퍼 위에서 레이어 승격/해제가 반복되며 리페인트 영역 하단 경계에 배경색(`--color3: #ffffff`)이 1px 블렌딩됩니다.

4. **왜 `Robot Parts`가 나올 때만 보이는가?**
- `Core Engine`과 `Environment`는 빠르게 완료(`Complete`)되어 정적 상태가 되지만, 3번째 줄인 `Robot Parts`는 모델 다운로드 동안 `status`(`0%`→`100%`)가 지속적으로 바뀌며 `TextScramble`과 뒷면 숫자 롤링(`.ticker-strip`)이 동시에 60fps로 돌기 때문입니다.
- 또한 3줄이 되면서 `#preloader-log`의 최하단 경계가 `90%` 숫자의 진한 녹색 획 바로 위를 지나가게 되어 화이트 라인이 선명하게 드러납니다.

---

### 해결 및 최적화 구현 가이드

아래 3가지 항목을 적용하여 서브픽셀 이음새와 불필요한 GPU 버퍼 충돌을 해결하고, 롤링 카운터의 마스크 효과 및 텍스트 전용 글로우를 최적화합니다.

#### 1. `text-scramble.ts`: `opacity: 0.4` 제거 및 태그 파싱 보호

`opacity` 대신 알파값이 포함된 `color-mix`를 사용하면 시각적 결과는 동일하면서 매 프레임 새 컴포지팅 레이어가 생기는 것을 방지할 수 있습니다. 또한 `this.chars`에 포함된 `<`, `>` 문자가 `innerHTML`에 그대로 들어가면 간헐적으로 태그 파싱이 깨질 수 있으므로 제거합니다.

```ts
// src/lib/text-scramble.ts
constructor(el: HTMLElement) {
  this.el = el;
  // '<', '>' 제거 (innerHTML 깨짐 방지)
  this.chars = '!-_\\/[]{}—=+*^?#________';
  this.queue = [];
  this.update = this.update.bind(this);
}

// update() 내부 수정: opacity 대신 color-mix 사용
output += `<span style="color: color-mix(in srgb, var(--color2) 40%, transparent);">${char}</span>`;
```

#### 2. `globals.css`: 롤링 카운터 마스크 유지 및 카운터 전용 `text-shadow` 분리

- `.ticker-window`의 상하 페이드 그라디언트 `mask-image`는 삭제하지 않고 유지합니다.
- `filter: drop-shadow`는 SVG 원형 바(`.loader-circle`)에만 유지하고, 텍스트인 `#preloader-bg-counter`에는 오프스크린 필터 버퍼를 만들지 않는 `text-shadow`를 사용하며 충분한 발광 효과를 위해 6중첩 블러(15px)를 적용합니다.

```css
/* src/app/globals.css */

/* Preloader Animations */
.ticker-window {
  height: 1em;
  width: 0.6em;
  overflow: hidden;
  position: relative;
  text-align: right;
  transition: opacity 0.2s;
  -webkit-mask-image: linear-gradient(rgba(0, 0, 0, 0) 0%, rgb(0, 0, 0) 10%, rgb(0, 0, 0) 90%, rgba(0, 0, 0, 0) 100%);
  mask-image: linear-gradient(rgba(0, 0, 0, 0) 0%, rgb(0, 0, 0) 10%, rgb(0, 0, 0) 90%, rgba(0, 0, 0, 0) 100%);
}

.ticker-strip {
  margin: 0;
  padding: 0;
  list-style: none;
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  transition: transform 0.25s cubic-bezier(0.87, 0, 0.13, 1);
}

.ticker-strip li {
  height: 1em;
  display: flex;
  justify-content: center;
  align-items: center;
  padding-top: 0.12em;
}

/* SVG 원형 바 전용 글로우 */
.glow-triple {
  filter: drop-shadow(0 0 5px var(--color5)) drop-shadow(0 0 5px var(--color5)) drop-shadow(0 0 5px var(--color5)) !important;
}

/* 카운터 텍스트 전용 글로우 */
.glow-triple-text {
  text-shadow: 0 0 15px var(--color5), 0 0 15px var(--color5), 0 0 15px var(--color5), 0 0 15px var(--color5), 0 0 15px var(--color5), 0 0 15px var(--color5);
}
```

#### 3. `Preloader.tsx`: 서브픽셀 정렬 제거, 레이어 격리 및 DOM 충돌 방지

- `#preloader-log`와 `#preloader-bg-counter`의 `top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2`를 `inset-0 flex items-center justify-center`로 대체하여 0.5px 서브픽셀 밀림을 원천 차단합니다.
- `#preloader-log`에 `isolate`와 `transform-gpu`를 적용해 뒷면 카운터와 컴포지팅 레이어를 완전히 분리합니다.
- `#preloader-bg-counter` 컨테이너에 `.glow-triple-text`를 적용하여 자식 텍스트 노드 전체에 풍부한 발광 효과를 부여합니다.
- `LogItem`은 React가 `{log.label}`, `{log.status}`를 가상 DOM으로 렌더링하는 동시에 `TextScramble`이 같은 `<span>`의 `innerHTML`을 직접 수정하며 발생하던 DOM 충돌을 방지하기 위해, `<span>` 내부를 비워두고 `TextScramble`이 단독으로 렌더링하도록 구성합니다.

```tsx
// src/components/Preloader.tsx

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
      statusRef.current.style.color = log.isComplete ? 'var(--color1)' : '';
    }
  }, [log.status, log.isComplete]);

  return (
    <div className="text-[1.2rem] font-bold my-[5px] whitespace-nowrap">
      {/* React 가상 DOM 텍스트 노드와 TextScramble innerHTML 충돌 방지 */}
      <span ref={labelRef} className="inline-block" />
      &nbsp;
      <span ref={statusRef} className="inline-block" />
    </div>
  );
}

export default function Preloader() {
  // ... (상태 및 링 SVG 계산 로직)

  return (
    <div
      id="preloader-overlay"
      className={clsx(
        "absolute top-0 left-0 w-full h-full bg-[var(--color3)] z-[9999] flex-col justify-center items-center transition-opacity duration-300 ease-[cubic-bezier(0.87,0,0.13,1)]",
        isLoadingVisible ? "flex opacity-100" : "flex opacity-0 pointer-events-none"
      )}
    >
      <div className="relative flex flex-col justify-center items-center scale-80">
        {/* inset-0 flex 중앙 정렬 및 glow-triple-text 적용 */}
        <div
          id="preloader-bg-counter"
          className="absolute inset-0 flex items-center justify-center text-[8rem] font-bold text-[var(--color2)] z-10 opacity-70 pointer-events-none leading-[1em] glow-triple-text"
        >
          <div className="ticker-window transition-opacity duration-200" style={{ opacity: h === 0 ? 0 : 1 }}>
            <ul className="ticker-strip" style={{ transform: `translateY(-${h}em)` }}><li></li><li>1</li></ul>
          </div>
          <div className="ticker-window transition-opacity duration-200" style={{ opacity: h === 0 && t === 0 ? 0 : 1 }}>
            <ul className="ticker-strip" style={{ transform: `translateY(-${t}em)` }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => <li key={n}>{n}</li>)}
            </ul>
          </div>
          <div className="ticker-window transition-opacity duration-200">
            <ul className="ticker-strip" style={{ transform: `translateY(-${o}em)` }}>
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => <li key={n}>{n}</li>)}
            </ul>
          </div>
          <div className="text-[4rem] h-[1em] flex items-end ml-[0.1em] relative top-[10px]">%</div>
        </div>

        {/* isolate + transform-gpu로 레이어 완전 분리 및 inset-0 flex 중앙 정렬 */}
        <div
          id="preloader-log"
          className="absolute inset-0 flex flex-col items-center justify-center text-center z-20 text-[var(--color4)] isolate transform-gpu"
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
```
