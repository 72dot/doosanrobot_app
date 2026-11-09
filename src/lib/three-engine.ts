import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { getDracoLoader } from './draco-loader';
import gsap from 'gsap';
import { useViewerStore, JointConfig } from '@/store/useViewerStore';
import { triggerHaptic } from './haptic-utils';

class ThreeViewerEngine {
  private canvas: HTMLCanvasElement | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private clock: THREE.Timer | null = null;
  private modelGroup: THREE.Group | null = null;
  private mixer: THREE.AnimationMixer | null = null;

  private animationId: number | null = null;

  // Configurations
  private configUrlParams: { modelFile: string; configFile: string | null; targetTitle: string; modelPath: string; envPath: string; envFile: string; visuals: any } | null = null;

  // Joints & Limits
  private loadedJoints: Record<string, THREE.Object3D> = {};
  private jointRings: Record<string, THREE.Mesh> = {};
  private jointAnimations: Record<string, any> = {};
  public JOINT_CONFIG: JointConfig[] = []; // Used internally, also pushed to Zustand

  private ringFades: Record<string, any> = {};
  private easeInOutExpo = gsap.parseEase("expo.inOut");
  private baseScale = 1.0;

  // Gyro / device tracking
  private identity = new THREE.Quaternion();
  private lastQ: THREE.Quaternion | null = null;
  private smoothQ: THREE.Quaternion | null = null;
  private lastX = 0; private lastY = 0; private lastZ = 0;
  private lastShakeTime = 0;
  private activePress: { id: string | null, delta: number, limitHit: boolean } = { id: null, delta: 0, limitHit: false };

  // Helper bindings
  private handleResizeBound = this.handleResize.bind(this);
  private handleOrientationBound = this.handleOrientation.bind(this);
  private handleMotionBound = this.handleMotion.bind(this);

  public init(canvas: HTMLCanvasElement, modelParam: string | null) {
    if (this.renderer) return; // Prevent double init
    this.canvas = canvas;
    // Three.js 170+ uses THREE.Timer built-in core for time management
    this.clock = new THREE.Timer();

    let targetFile = 'empty.glb';
    let targetTitle = 'EMPTY';
    let configFile = null;

    if (modelParam) {
      targetFile = modelParam + '.glb';
      configFile = modelParam + '.json';
      targetTitle = modelParam.toUpperCase();
    }

    this.configUrlParams = {
      modelPath: '/models/',
      modelFile: targetFile,
      configFile: configFile,
      envPath: '/textures/',
      envFile: 'envmap.hdr',
      targetTitle,
      visuals: {
        debug: false,
        base_plate: { enabled: true, target: "base_body_joint", radius: 1.0, color_inner: [0, 0, 0, 0.5], color_outer: [0, 0, 0, 0] },
        joint_rings: { enabled: true, color: "#00e600", radius: 0.35, tube: 0.02, opacity: 1.0 }
      }
    };

    useViewerStore.getState().setModelInfo(targetFile, targetTitle);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xf5f5f7);

    this.camera = new THREE.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 0.1, 1000);
    this.camera.position.set(0, 0.5, 1.5);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, alpha: false });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const renderScene = new RenderPass(this.scene, this.camera);
    // 은은하고 선명한 그린 네온 글로우 유지를 위한 Bloom 튜닝
    const bloomParams = { strength: 0.18, radius: 0.15, threshold: 1.05 };
    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), bloomParams.strength, bloomParams.radius, bloomParams.threshold);
    const outputPass = new OutputPass();

    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(renderScene);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(outputPass);

    // 조명 설정 (3점 조명 및 고해상도 타이트 섀도우)
    const ambientLight = new THREE.AmbientLight(0xffffff, 0.15);
    if (this.scene) this.scene.add(ambientLight);

    // 주광 (Key Light) - 우측 상단에서 강한 대비와 선명한 음영 생성
    const keyLight = new THREE.DirectionalLight(0xffffff, 2.8);
    keyLight.position.set(6, 8, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.bias = -0.00005;
    keyLight.shadow.normalBias = 0.035;
    keyLight.shadow.camera.near = 0.5;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -3.5;
    keyLight.shadow.camera.right = 3.5;
    keyLight.shadow.camera.top = 4.0;
    keyLight.shadow.camera.bottom = -1.5;
    if (this.scene) this.scene.add(keyLight);

    // 보조광 (Fill Light) - 좌측 암부의 디테일을 은은하게 살려주는 쿨톤 필라이트
    const fillLight = new THREE.DirectionalLight(0xd0e0ff, 0.7);
    fillLight.position.set(-6, 2, 4);
    fillLight.castShadow = false;
    if (this.scene) this.scene.add(fillLight);

    // 역광 (Rim Light) - 로봇팔 후면에서 형태 윤곽선과 메탈릭 림 하이라이트 생성
    const rimLight = new THREE.DirectionalLight(0xffffff, 2.0);
    rimLight.position.set(0, 5, -8);
    rimLight.castShadow = false;
    if (this.scene) this.scene.add(rimLight);

    this.modelGroup = new THREE.Group();
    this.scene.add(this.modelGroup);

    window.addEventListener('resize', this.handleResizeBound);

    // Initial Loading Procedure
    const runSequence = async () => {
      useViewerStore.getState().setErasing(false);
      useViewerStore.getState().clearLoadingLog();
      useViewerStore.getState().setLoadingPercent(0);
      useViewerStore.getState().setIsLoadingVisible(true);

      await this.runLoadingStep("Joint Config", 30, async () => {
        await this.loadJointConfig();
      });
      await this.runLoadingStep("3D Assets", 100, async (cb) => {
        await this.loadEnvironmentAndModel(cb);
      });

      // 로딩 완료 후 잠시 대기
      await new Promise(r => setTimeout(r, 600));
      
      // 프리로더 페이드아웃 시작
      useViewerStore.getState().setIsLoadingVisible(false);
      
      // Zustand의 메인 로딩 상태 해제
      useViewerStore.getState().setLoading(false);
    };
    runSequence();

    // Subscribe to Zustand state changes instead of animating inside a closed loop directly
    useViewerStore.subscribe((state) => {
      this.activePress = state.activePress;
    });

    // Optional workaround for iOS Safari passive listener errors
    document.addEventListener('touchmove', this.touchPreventDefault, { passive: false });
  }

  private async runLoadingStep(label: string, targetGlobalPercent: number, taskPromise: (cb: (p: number) => void) => Promise<void>, customSuccessText?: () => string) {
    const store = useViewerStore.getState();
    store.addLoadingLog(label);
    await new Promise(r => setTimeout(r, 200));

    const startPercent = store.loadingPercent;
    const range = targetGlobalPercent - startPercent;
    let localIdealPercent = 0;
    let realLoadingFinished = false;

    const task = taskPromise((localPct) => { localIdealPercent = localPct; })
      .then(() => { localIdealPercent = 100; realLoadingFinished = true; })
      .catch((e) => { console.error(e); realLoadingFinished = true; });

    let currentVisual = startPercent;

    await new Promise<void>((resolve) => {
      const loop = () => {
        const tempTarget = startPercent + (localIdealPercent / 100) * range;
        const diff = tempTarget - currentVisual;

        currentVisual += diff * 0.08;
        if (currentVisual > tempTarget) currentVisual = tempTarget;

        if (realLoadingFinished) {
          const finalDiff = targetGlobalPercent - currentVisual;
          currentVisual += finalDiff * 0.1;

          if (targetGlobalPercent - currentVisual < 0.5) {
            currentVisual = targetGlobalPercent;
            store.setLoadingPercent(currentVisual);
            resolve();
            return;
          }
        }

        store.setLoadingPercent(currentVisual);
        requestAnimationFrame(loop);
      };
      requestAnimationFrame(loop);
    });

    await task;

    const msg = customSuccessText ? customSuccessText() : undefined;
    store.updateLoadingLog(label, true, msg);
    await new Promise(r => setTimeout(r, 300));
  }

  private touchPreventDefault = (e: TouchEvent) => {
    if (e.touches.length > 1) e.preventDefault();
  };

  private handleResize() {
    if (!this.camera || !this.renderer || !this.composer) return;
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.composer.setSize(window.innerWidth, window.innerHeight);
  }

  // ============== HELPER MATH & LOGICS ==============

  private mapRangeClamped(value: number, inMin: number, inMax: number, outMin: number, outMax: number) {
    const trueMin = Math.min(inMin, inMax);
    const trueMax = Math.max(inMin, inMax);
    const clampedVal = Math.max(trueMin, Math.min(trueMax, value));
    if (Math.abs(inMax - inMin) < 0.0001) return outMin;
    return (clampedVal - inMin) * (outMax - outMin) / (inMax - inMin) + outMin;
  }

  private resolveConfigVariables(data: any) {
    const config = this.configUrlParams!.visuals;
    if (data.visuals) {
      if (data.visuals.base_plate) Object.assign(config.base_plate, data.visuals.base_plate);
      if (data.visuals.joint_rings) Object.assign(config.joint_rings, data.visuals.joint_rings);
      if (data.visuals.debug !== undefined) config.debug = data.visuals.debug;
    }
    if (!data || !data.variables || !data.joints) return data.joints || data;
    const vars = data.variables;
    const joints = data.joints;
    const compute = (expr: string) => {
      let processed = expr.replace(/\$([a-zA-Z0-9_]+)/g, (match, varName) => {
        return (vars[varName] === undefined) ? '0' : vars[varName].toString();
      });
      try { return new Function('return ' + processed)(); } catch (e) { return 0; }
    };
    const traverse = (obj: any) => {
      for (let key in obj) {
        const val = obj[key];
        if (typeof val === 'string' && val.includes('$')) obj[key] = compute(val);
        else if (typeof val === 'object' && val !== null) traverse(val);
      }
    };
    traverse(joints);
    return joints;
  }

  private async loadJointConfig() {
    if (!this.configUrlParams?.configFile) return;
    try {
      const fullPath = `${this.configUrlParams.modelPath}${this.configUrlParams.configFile}?v=${Date.now()}`;
      const response = await fetch(fullPath);
      if (!response.ok) throw new Error("Config not found");
      const rawData = await response.json();

      if (rawData && rawData.visuals && rawData.visuals.name) {
        useViewerStore.getState().setModelInfo(this.configUrlParams.modelFile, rawData.visuals.name);
      }

      let finalJointConfig: JointConfig[] = [];
      if (rawData && (rawData.variables || rawData.visuals)) finalJointConfig = this.resolveConfigVariables(rawData);
      else if (Array.isArray(rawData)) finalJointConfig = rawData;
      else if (rawData && rawData.joints) finalJointConfig = rawData.joints;

      if (finalJointConfig && finalJointConfig.length > 0) {
        finalJointConfig.forEach(joint => {
          if (!joint.label) joint.label = joint.id;
          if (!joint.id.endsWith('_joint')) {
            joint.id = joint.id + '_joint';
          }
          if (joint.constraint && joint.constraint.target) {
            if (!joint.constraint.target.endsWith('_joint')) {
              joint.constraint.target = joint.constraint.target + '_joint';
            }
          }
        });

        this.JOINT_CONFIG = finalJointConfig;
        useViewerStore.getState().setJoints(this.JOINT_CONFIG);
      }
    } catch (e) { console.warn("Config Load Error", e); this.JOINT_CONFIG = []; }
  }

  // ============== SCENE GEN & VISUALS ==============

  private createBaseGradient(parentObj: THREE.Object3D, config: any) {
    if (!config || !config.enabled) return;
    if (this.configUrlParams?.visuals.debug) {
      const geo = new THREE.CircleGeometry(config.radius, 32);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff0000, wireframe: true, side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.x = -Math.PI / 2;
      parentObj.add(mesh);
      return;
    }
    const vertexShader = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
    const fragmentShader = `uniform vec4 colorInner; uniform vec4 colorOuter; varying vec2 vUv; void main() { float dist = distance(vUv, vec2(0.5)); float t = smoothstep(0.0, 0.5, dist); gl_FragColor = mix(colorInner, colorOuter, t); }`;
    const geometry = new THREE.PlaneGeometry(config.radius * 2, config.radius * 2);
    const material = new THREE.ShaderMaterial({
      uniforms: {
        colorInner: { value: new THREE.Vector4(...config.color_inner) },
        colorOuter: { value: new THREE.Vector4(...config.color_outer) }
      },
      vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.rotation.x = -Math.PI / 2;
    parentObj.add(mesh);
  }

  private createJointRing(parentObj: THREE.Object3D, jointId: string, visualConfig: any) {
    if (!visualConfig || !visualConfig.enabled) return;
    const debugMode = this.configUrlParams?.visuals.debug;
    const geometry = new THREE.TorusGeometry(visualConfig.radius, visualConfig.tube, 32, 100);
    let material;
    if (debugMode) {
      material = new THREE.MeshBasicMaterial({ color: 0x00ff00, wireframe: true, depthTest: false });
    } else {
      const glowColor = new THREE.Color(visualConfig.color);
      glowColor.multiplyScalar(1.8);
      material = new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0, side: THREE.DoubleSide, toneMapped: true });
    }
    const ring = new THREE.Mesh(geometry, material);
    const jointConf = this.JOINT_CONFIG.find(j => j.id === jointId);
    if (jointConf) {
      if (jointConf.axis === 'x') ring.rotation.y = Math.PI / 2;
      else if (jointConf.axis === 'y') ring.rotation.x = Math.PI / 2;
    }
    ring.visible = debugMode;
    parentObj.add(ring);
    this.jointRings[jointId] = ring;
  }

  private loadEnvironmentAndModel(cb?: (p: number) => void): Promise<void> {
    return new Promise((resolveMain, rejectMain) => {
      if (!this.configUrlParams || !this.scene) return resolveMain();
      new HDRLoader().setPath(this.configUrlParams.envPath).load(this.configUrlParams.envFile, env => {
        env.mapping = THREE.EquirectangularReflectionMapping;
        this.scene!.environment = env;
        // 환경광(IBL) 과다로 인해 섀도우가 씻겨나가지 않도록 강도 제어 (기본 1.0 → 0.3)
        (this.scene as any).environmentIntensity = 0.3;
        if (cb) cb(20);
        const attemptLoad = (fileToLoad: string, isFallback: boolean) => {
          new GLTFLoader()
            .setPath(this.configUrlParams!.modelPath)
            .setDRACOLoader(getDracoLoader())
            .load(fileToLoad, gltf => {
            if (isFallback) {
              useViewerStore.getState().setModelInfo('empty.glb', 'EMPTY');
              this.configUrlParams!.targetTitle = 'EMPTY';
            }
            const model = gltf.scene;
            if (gltf.animations && gltf.animations.length > 0) {
              this.mixer = new THREE.AnimationMixer(model);
              gltf.animations.forEach((clip) => this.mixer!.clipAction(clip).play());
            }
            const box = new THREE.Box3().setFromObject(model);
            const center = box.getCenter(new THREE.Vector3());
            const size = box.getSize(new THREE.Vector3());

            this.baseScale = 0.5 / Math.max(size.x, size.y, size.z);
            model.scale.setScalar(this.baseScale);

            const targetY = (box.min.y + size.y * 0.5) * this.baseScale;
            model.position.set(-center.x * this.baseScale, -targetY, -center.z * this.baseScale);

            model.updateMatrixWorld(true);
            const visuals = this.configUrlParams!.visuals || {};

            if (visuals.base_plate && visuals.base_plate.target) {
              const baseJoint = model.getObjectByName(visuals.base_plate.target);
              if (baseJoint) {
                const basePos = new THREE.Vector3();
                baseJoint.getWorldPosition(basePos);
                model.position.x -= basePos.x;
                model.position.z -= basePos.z;
              }
            }

            if (visuals.base_plate && visuals.base_plate.enabled) {
              let targetObj: THREE.Object3D = model;
              const pConf = visuals.base_plate;
              if (pConf.target) {
                const found = model.getObjectByName(pConf.target);
                if (found) targetObj = found;
              }
              this.createBaseGradient(targetObj, pConf);
            }

            this.JOINT_CONFIG.forEach(config => {
              const foundObj = model.getObjectByName(config.id);
              if (foundObj) {
                foundObj.rotation.order = 'ZYX';
                this.loadedJoints[config.id] = foundObj;
                useViewerStore.getState().setLogicalTarget(config.id, THREE.MathUtils.radToDeg(foundObj.rotation[config.axis as 'x' | 'y' | 'z']));
                this.createJointRing(foundObj, config.id, visuals.joint_rings);
              }
            });

            model.traverse(m => {
              if ((m as THREE.Mesh).isMesh) {
                const mesh = m as THREE.Mesh;
                if (mesh.material) mesh.material = (mesh.material as THREE.Material).clone();
                const mat = mesh.material as any;
                if (mesh.geometry.type === 'TorusGeometry' || mat.type === 'ShaderMaterial' || mat.wireframe) {
                  mesh.castShadow = false; mesh.receiveShadow = false;
                } else {
                  mesh.castShadow = true; mesh.receiveShadow = true;
                  if (mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
                    const matName = (mat.name || '').toLowerCase();
                    const nodeName = (mesh.name || '').toLowerCase();
                    const isMetal = matName.includes('metal') || matName.includes('steel') || matName.includes('chrome') || matName.includes('joint') || nodeName.includes('shaft') || nodeName.includes('bolt');
                    if (isMetal) {
                      mat.metalness = 0.85;
                      mat.roughness = 0.25;
                    } else {
                      mat.metalness = 0.05;
                      mat.roughness = 0.55;
                    }
                    mat.envMapIntensity = 0.6;
                    mat.needsUpdate = true;
                  }
                }
              }
            });

            this.modelGroup!.add(model);
            if (cb) cb(100);
            resolveMain();
          }, (xhr) => {
            if (cb) {
              const modelP = xhr.total > 0 ? (xhr.loaded / xhr.total) * 100 : 50;
              cb(20 + modelP * 0.8);
            }
          }, (error) => {
            if (!isFallback) {
              console.warn('Target model not found, falling back to EMPTY model...', error);
              attemptLoad('empty.glb', true);
            } else {
              console.error('Model Error:', error);
              useViewerStore.getState().setLoading(true, "Model Load Error");
              rejectMain(error);
            }
          });
        };
        attemptLoad(this.configUrlParams!.modelFile, false);
      });
    });
  }

  // ============== INTERACTIONS ==============

  private setRingFade(id: string, targetOpacity: number) {
    const ring = this.jointRings[id];
    if (!ring) return;
    ring.visible = true;
    const currentOpacity = (ring.material as THREE.MeshBasicMaterial).opacity;
    this.ringFades[id] = {
      startTime: performance.now(),
      startOpacity: currentOpacity,
      targetOpacity: targetOpacity,
      duration: 200
    };
  }

  public getDynamicLimits(config: JointConfig): [number, number] | null {
    if (!config.limits) return null;
    let curMin = config.limits[0];
    let curMax = config.limits[1];

    const logicalTargets = useViewerStore.getState().logicalTargets;

    if (config.constraint && config.constraint.target) {
      const targetConfig = this.JOINT_CONFIG.find(j => j.id === config.constraint!.target);
      if (targetConfig) {
        const targetVal = logicalTargets[targetConfig.id] ?? 0;
        const c = config.constraint;
        if (c.minRef) curMin = this.mapRangeClamped(targetVal, c.minRef.src[0], c.minRef.src[1], c.minRef.dst[0], c.minRef.dst[1]);
        if (c.maxRef) curMax = this.mapRangeClamped(targetVal, c.maxRef.src[0], c.maxRef.src[1], c.maxRef.dst[0], c.maxRef.dst[1]);
      }
    }
    return [Math.max(config.limits[0], curMin), Math.min(config.limits[1], curMax)];
  }

  private applyContinuousRotation() {
    if (!this.activePress.id) return;

    const id = this.activePress.id;
    const config = this.JOINT_CONFIG.find(j => j.id === id);
    const obj = this.loadedJoints[id];
    if (!obj || !config) return;

    let currentDeg = useViewerStore.getState().logicalTargets[id] ?? THREE.MathUtils.radToDeg(obj.rotation[config.axis as 'x' | 'y' | 'z']);
    let nextDeg = currentDeg + this.activePress.delta;

    const limits = this.getDynamicLimits(config);
    if (limits) {
      const [min, max] = limits;
      const constrainedDeg = Math.max(min, Math.min(max, nextDeg));

      if (constrainedDeg !== nextDeg) {
        if (!this.activePress.limitHit) {
          triggerHaptic([50, 50, 50]);
          useViewerStore.getState().setActivePress(id, this.activePress.delta, true);
        }
      } else {
        if (this.activePress.limitHit) {
          useViewerStore.getState().resetActivePressLimitHit();
        }
      }
      nextDeg = constrainedDeg;
    }

    useViewerStore.getState().setLogicalTarget(id, nextDeg);
    obj.rotation[config.axis as 'x' | 'y' | 'z'] = THREE.MathUtils.degToRad(nextDeg);

    if (this.jointAnimations[id]) delete this.jointAnimations[id];
  }

  private updateRingFades() {
    const now = performance.now();
    for (let id in this.ringFades) {
      const fade = this.ringFades[id];
      const ring = this.jointRings[id];
      if (!ring) continue;

      const elapsed = now - fade.startTime;
      let t = Math.min(elapsed / fade.duration, 1.0);
      const easedT = this.easeInOutExpo(t);
      (ring.material as THREE.MeshBasicMaterial).opacity = fade.startOpacity + (fade.targetOpacity - fade.startOpacity) * easedT;

      if (t >= 1.0) {
        if (fade.targetOpacity === 0 && !this.configUrlParams?.visuals.debug) {
          ring.visible = false;
        }
        delete this.ringFades[id];
      }
    }
  }

  private updateJointAnimations() {
    const now = performance.now();
    this.JOINT_CONFIG.forEach(config => {
      const anim = this.jointAnimations[config.id];
      if (!anim) return;
      const obj = this.loadedJoints[config.id];
      if (!obj) return;
      const elapsed = now - anim.startTime;

      if (anim.showRing && this.jointRings[config.id]) {
        const ring = this.jointRings[config.id];
        const maxTargetOpacity = this.configUrlParams?.visuals.joint_rings.opacity || 1.0;
        const progress = Math.min(elapsed / anim.duration, 1.0);
        let currentAlpha = 0;
        if (progress < 0.2) {
          currentAlpha = (progress / 0.2) * maxTargetOpacity;
        } else if (progress > 0.8) {
          currentAlpha = ((1.0 - progress) / 0.2) * maxTargetOpacity;
        } else {
          currentAlpha = maxTargetOpacity;
        }
        (ring.material as THREE.MeshBasicMaterial).opacity = currentAlpha;
      }

      const axis = config.axis as 'x' | 'y' | 'z';
      if (elapsed >= anim.duration) {
        obj.rotation[axis] = anim.endRad;
        if (anim.showRing && this.jointRings[config.id] && !this.configUrlParams?.visuals.debug) {
          this.jointRings[config.id].visible = false;
          (this.jointRings[config.id].material as THREE.MeshBasicMaterial).opacity = 0;
        }
        delete this.jointAnimations[config.id];
        return;
      }
      const timeProgress = elapsed / anim.duration;
      const easedProgress = this.easeInOutExpo(timeProgress);
      const currentRad = anim.startRad + (anim.endRad - anim.startRad) * easedProgress;
      obj.rotation[axis] = currentRad;
    });
  }

  public resetAllJoints() {
    const now = performance.now();
    this.JOINT_CONFIG.forEach(config => {
      const obj = this.loadedJoints[config.id];
      if (!obj) return;
      let currentDeg = useViewerStore.getState().logicalTargets[config.id] ?? 0;
      let targetDeg = 0;
      const limits = this.getDynamicLimits(config);
      if (limits === null) {
        targetDeg = Math.round(currentDeg / 360) * 360;
      } else {
        targetDeg = 0;
      }
      useViewerStore.getState().setLogicalTarget(config.id, targetDeg);
      this.jointAnimations[config.id] = {
        startTime: now,
        startRad: obj.rotation[config.axis as 'x' | 'y' | 'z'],
        endRad: THREE.MathUtils.degToRad(targetDeg),
        duration: 2000,
        showRing: false
      };
      if (this.jointRings[config.id] && !this.configUrlParams?.visuals.debug) {
        this.jointRings[config.id].visible = false;
      }
    });
  }

  public handleOrientation(e: DeviceOrientationEvent) {
    if (e.beta == null || e.gamma == null) return;
    const beta = e.beta * Math.PI / 180, gamma = e.gamma * Math.PI / 180, alpha = (e.alpha || 0) * Math.PI / 180;
    // Update Zustand HUD
    useViewerStore.getState().updateGyro(e.beta, e.gamma, e.alpha || 0);

    const rawQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(beta, gamma, alpha, 'ZXY'));
    if (!this.smoothQ) { this.smoothQ = rawQ.clone(); this.lastQ = rawQ.clone(); return; }
    this.smoothQ.slerp(rawQ, 0.15);
    const delta = this.lastQ!.clone().invert().multiply(this.smoothQ);
    const MathClamped = Math.min(1, Math.max(-1, delta.w));
    const angle = 2 * Math.acos(MathClamped);
    if (angle > 0.0001) {
      const axis = new THREE.Vector3(delta.x, delta.y, delta.z).normalize();
      this.modelGroup!.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle * 3)); // sensitivity 3
    }
    this.lastQ = this.smoothQ.clone();
  }

  public handleMotion(e: DeviceMotionEvent) {
    const acc = e.accelerationIncludingGravity; if (!acc) return;
    const curTime = Date.now();
    if ((curTime - this.lastShakeTime) > 1000) {
      if ((Math.abs(this.lastX - acc.x!) + Math.abs(this.lastY - acc.y!) + Math.abs(this.lastZ - acc.z!)) > 20) {
        this.resetAllJoints();
        triggerHaptic([100, 50, 100]);
        this.lastShakeTime = curTime;
      }
      this.lastX = acc.x!; this.lastY = acc.y!; this.lastZ = acc.z!;
    }
  }

  public startMoving(id: string, delta: number) {
    useViewerStore.getState().setActivePress(id, delta, false);
    const maxOpacity = this.configUrlParams?.visuals.joint_rings.opacity || 1.0;
    this.setRingFade(id, maxOpacity);
  }

  public stopMoving(id: string) {
    const state = useViewerStore.getState();
    if (state.activePress.id === id) {
      state.setActivePress(null, 0, false);
      this.setRingFade(id, 0);
    }
  }

  public startAnimationLoop() {
    if (this.animationId !== null) return;

    // Bind Device Events here
    if (typeof window !== 'undefined') {
      window.addEventListener('deviceorientation', this.handleOrientationBound);
      window.addEventListener('devicemotion', this.handleMotionBound);
    }

    const animate = () => {
      this.animationId = requestAnimationFrame(animate);
      if (!this.clock || !this.renderer || !this.scene || !this.camera || !this.modelGroup) return;
      this.clock.update();
      const delta = this.clock.getDelta();
      if (this.mixer) this.mixer.update(delta);

      this.applyContinuousRotation();
      this.updateRingFades();
      this.updateJointAnimations();

      const state = useViewerStore.getState();
      const currentZ = state.currentZoomPercent;
      const targetZ = state.targetZoomPercent;

      const nextCurrentZ = currentZ + (targetZ - currentZ) * 0.1;
      useViewerStore.getState().setCurrentZoom(nextCurrentZ);

      if (this.modelGroup.children.length > 0) {
        this.modelGroup.scale.setScalar(nextCurrentZ / 100);
      }

      this.modelGroup.quaternion.slerp(this.identity, 0.03);

      if (this.composer) this.composer.render();
      else this.renderer.render(this.scene, this.camera);
    };
    animate();
  }

  public stopAnimationLoop() {
    if (this.animationId !== null) {
      cancelAnimationFrame(this.animationId);
      this.animationId = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('deviceorientation', this.handleOrientationBound);
      window.removeEventListener('devicemotion', this.handleMotionBound);
    }
  }
}

export const threeEngine = new ThreeViewerEngine();
