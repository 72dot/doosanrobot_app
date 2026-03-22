'use client';

import { useEffect, useRef } from 'react';
import { initMediaPipe } from '@/lib/mediapipe-utils';
import { useViewerStore } from '@/store/useViewerStore';

export default function CameraPreview() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isStarted = useViewerStore(state => state.isStarted);

  useEffect(() => {
    if (videoRef.current && canvasRef.current) {
      // It initializes silently in background
      initMediaPipe(videoRef.current, canvasRef.current);
    }
    
    const handleResize = () => {
      if (canvasRef.current) {
        const aspect = window.innerWidth / window.innerHeight;
        canvasRef.current.width = 100;
        canvasRef.current.height = 100 / aspect;
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <>
      <video ref={videoRef} id="input-video" className="hidden" playsInline muted></video>
      <canvas 
        ref={canvasRef} 
        id="cam-preview" 
        className={`absolute bottom-[20px] right-[20px] bg-transparent border border-white/30 rounded-[10px] z-[100] shadow-[0_8px_32px_rgba(0,0,0,0.1)] -scale-x-100 backdrop-blur-[5px] grayscale ${isStarted ? 'block' : 'hidden'}`}
      ></canvas>
    </>
  );
}
