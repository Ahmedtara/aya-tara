import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Right step — تسجيل الدخول',
  description: 'منصة Right step لأولياء أمور أطفال التوحد وذوي الإعاقة'
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <body>{children}</body>
    </html>
  );
}
