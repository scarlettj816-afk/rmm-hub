import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'RMM Console',
  description: 'Device monitoring and remote management',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="console-shell min-h-screen font-sans antialiased">
        {children}
      </body>
    </html>
  );
}
