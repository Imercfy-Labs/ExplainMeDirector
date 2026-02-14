import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'ExplainMe Director',
  description: 'Director module admin',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="bg-[#0B0F19] text-white">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
