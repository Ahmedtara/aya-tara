import { redirect } from 'next/navigation';
import { requireAdmin } from '@/lib/auth';
import AdminPanel from './AdminPanel';

export default async function AdminPage() {
  const admin = await requireAdmin();
  if (!admin) redirect('/login');
  return (
    <main style={{ maxWidth: 720, margin: '0 auto', padding: 24 }}>
      <h1 style={{ fontSize: 26 }}>إدارة حسابات أولياء الأمور</h1>
      <p style={{ color: '#6b543a', lineHeight: 1.8 }}>
        أنت مسجّل كأدمن. من هنا تنشئ حسابات أولياء الأمور، وتغيّر كلمات مرورهم، وتعدّل بياناتهم،
        وتعطّل حساباً أو تفعّله في أي وقت، وتحذف الحسابات. الحسابات تعمل فوراً بعد إنشائها، من أي جهاز بعد تسجيل الدخول.
      </p>
      <p><a href="/app">← العودة إلى المنصة</a></p>
      <AdminPanel />
    </main>
  );
}
