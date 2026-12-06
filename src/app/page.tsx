import ClientViewer from '@/components/ClientViewer';
import { Metadata } from 'next';

export default function Page() {
  return (
    <main className="w-full h-[100dvh] overflow-hidden relative">
      {/* Preload Google Material Symbols */}
      <link
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,0..200"
        rel="stylesheet"
      />
      <ClientViewer modelName={null} />
    </main>
  );
}
