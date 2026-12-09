import type { Metadata } from 'next';
import './globals.css';
import { Navbar } from '@/components/Navbar';
import { PunchGate } from '@/components/PunchGate';
import { PosStoreProvider } from '@/lib/store';

export const metadata: Metadata = {
  title: 'BistroPOS | Restaurant Billing Portal',
  description: 'Restaurant Billing, KOT & POS System built with Amazon-Model architecture',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <PosStoreProvider>
          <Navbar />
          <main className="container" style={{ paddingTop: 18, paddingBottom: 48 }}>
            <PunchGate>{children}</PunchGate>
          </main>
        </PosStoreProvider>
      </body>
    </html>
  );
}
