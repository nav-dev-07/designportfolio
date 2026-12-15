import type { Metadata } from 'next';
import Link from 'next/link';
import DesignWall from '@/components/design-wall';
import { designs } from '@/lib/content';

export const metadata: Metadata = {
  title: 'Graphic designs',
  description: `${designs.length} posters by Navnisha, arranged by colour.`,
};

export default function DesignsPage() {
  return (
    <main className="wall-page">
      <header>
        <Link href="/#designs">Back to the tower</Link>
        <h1>Graphic designs</h1>
        <p>{designs.length} posters, arranged by colour.</p>
      </header>
      <DesignWall />
    </main>
  );
}
