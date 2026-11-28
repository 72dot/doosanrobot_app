import type { Metadata, Viewport } from "next";
import "./globals.css";

import Script from "next/script";

export const metadata: Metadata = {
  title: "HD HYUNDAI ROBOTICS | ROBOT VIEWER",
  description: "HD Hyundai Robotics : Gyro Interaction System",
  icons: {
    icon: "https://72dot.com/viewer/img/hdrobotics_symbol.svg",
  },
};

// 모바일 웹앱 환경 제한 (사용자 확대/축소 등 방지)
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <head>
        <Script src="https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js" strategy="beforeInteractive" />
        <Script src="https://cdn.jsdelivr.net/npm/@mediapipe/control_utils/control_utils.js" strategy="beforeInteractive" />
        <Script src="https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/face_mesh.js" strategy="beforeInteractive" />
      </head>
      <body>{children}</body>
    </html>
  );
}
