import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';

let dracoLoaderInstance: DRACOLoader | null = null;

/**
 * Draco 압축 GLB 디코딩을 위한 DRACOLoader 싱글톤 인스턴스 반환
 * @returns {DRACOLoader} 설정이 완료된 DRACOLoader 인스턴스
 */
export function getDracoLoader(): DRACOLoader {
  if (!dracoLoaderInstance) {
    dracoLoaderInstance = new DRACOLoader();
    // public/draco/ 경로의 WASM/JS 디코더 에셋 지정
    dracoLoaderInstance.setDecoderPath('/draco/');
    dracoLoaderInstance.setDecoderConfig({ type: 'wasm' });
  }
  return dracoLoaderInstance;
}
