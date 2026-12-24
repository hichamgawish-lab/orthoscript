import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'OrthoScript — Orthopedic Research & Manuscript Studio',
  description: 'A professional research workstation for orthopedic surgery: protocol builder, real statistical analysis, scientific writing, reference management, manuscript review, and submission exports.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#17324d',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
