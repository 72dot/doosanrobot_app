import ClientViewer from '@/components/ClientViewer';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'DOOSAN ROBOTICS | ROBOT VIEWER',
  icons: {
    icon: 'https://72dot.com/viewer/img/doosan_symbol.svg',
  },
};

export default async function Page(props: { params: Promise<{ modelName: string }> | { modelName: string } }) {
  const params = await props.params;

  return (
    <main className="w-full h-[100dvh] overflow-hidden relative">
      {/* Preload Google Material Symbols */}
      <link
        href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,0..200"
        rel="stylesheet"
      />
      <ClientViewer modelName={params.modelName} />
    </main>
  );
}
