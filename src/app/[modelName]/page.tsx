import ClientViewer from '@/components/ClientViewer';
import { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'DOOSAN ROBOTICS | ROBOT VIEWER',
  icons: {
    icon: '/img/doosan_symbol.svg',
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

      <style dangerouslySetInnerHTML={{
        __html: `
        .material-symbols-outlined {
          font-size: unset !important;
          vertical-align: middle;
          font-variation-settings: 'wght' 300, 'GRAD' 200;
        }
      `}} />
      <ClientViewer modelName={params.modelName} />
    </main>
  );
}
