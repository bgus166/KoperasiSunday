import type { Metadata } from 'next';
import '@fontsource-variable/plus-jakarta-sans';
import { Toaster } from '@/components/ui/sonner';
import './globals.css';

export const metadata: Metadata = {
  title: 'Koperasi Sunday',
  description: 'Portal Anggota & Dashboard Pengurus Koperasi Karyawan',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen bg-background text-foreground antialiased">
        {children}
        <Toaster />
      </body>
    </html>
  );
}
