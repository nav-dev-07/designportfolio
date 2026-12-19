import type { Metadata, Viewport } from 'next';
import { Manrope } from 'next/font/google';
import localFont from 'next/font/local';
import PlaneCursor from '@/components/plane-cursor';
import './globals.css';

const bostone = localFont({ src: './fonts/Bostone.ttf', variable: '--font-bostone', display: 'swap' });

const manrope = Manrope({ variable: '--font-manrope', subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Navnisha | Design and AI', template: '%s | Navnisha' },
  description: 'Navnisha is a Computer Science student specializing in AI and Big Data who makes websites, graphic designs, typography and visual content.',
};

export const viewport: Viewport = { themeColor: '#4a3a9e' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${bostone.variable} ${manrope.variable}`} suppressHydrationWarning>
      <body>{children}<PlaneCursor /></body>
    </html>
  );
}
