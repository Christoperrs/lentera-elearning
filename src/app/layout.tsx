import type { Metadata } from 'next';
import { JetBrains_Mono, Urbanist } from 'next/font/google';
import './globals.css';
import { ClientPolyfills } from '@/components/ClientPolyfills';

const urbanist = Urbanist({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'Lentera — Platform E-Learning & Evaluasi Terpadu',
  description:
    'Ruang belajar modular, manajemen kelas, pembuat ujian, pengawasan langsung, dan analitik nilai untuk guru dan siswa.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="id"
      className={`${urbanist.variable} ${jetbrainsMono.variable}`}
    >
      <body>
        <ClientPolyfills />
        {children}
      </body>
    </html>
  );
}
