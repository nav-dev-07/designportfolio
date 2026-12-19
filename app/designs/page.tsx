import type { Metadata } from 'next';
import PosterStreet from '@/components/poster-street';
import { designs } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Graphic designs',
  description: `${designs.length} posters by Navnisha, hung across a street you can walk down.`,
};

export default function DesignsPage() {
  return (
    <>
      <noscript>
        <style>{`.street-stage,.street-walk,.street-end,.street-note,.street .flight,.street::after{display:none!important}.street .street-back,.street h1{position:static!important}.street .wall{position:static!important;width:auto!important;height:auto!important;clip-path:none!important;display:grid!important}.street{padding:var(--gutter)}`}</style>
      </noscript>
      <PosterStreet />
    </>
  );
}
