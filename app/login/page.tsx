import { redirect } from 'next/navigation';
import { requireUser } from '@/lib/auth';
import LoginForm from './LoginForm';

export default async function LoginPage() {
  const user = await requireUser();
  if (user) redirect('/app');
  return (
    <main style={styles.page}>
      <div style={styles.card}>
        <div style={styles.brand}>Aya.Tara</div>
        <h1 style={styles.title}>معاً نتعلم</h1>
        <p style={styles.sub}>
          منصة أولياء أمور أطفال التوحد وذوي الإعاقة
          <br />
          أخصائية اضطراب التوحد: آية إبراهيم الطارة
          <br />
          بكالوريوس علوم الإعاقة والتأهيل — جامعة الزقازيق
          <br />
          مركز الوفاء لتأهيل الأشخاص ذوي الإعاقة — ولاية بدية
        </p>
        <LoginForm />
        <p style={styles.hint}>هذه المنصة مخصصة لأولياء الأمور المسجّلين. للدخول تواصل مع إدارة المركز.</p>
      </div>
    </main>
  );
}

const styles: Record<string, React.CSSProperties> = {
  page: {
    minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center',
    padding: 20, background: 'linear-gradient(160deg, #F6EDD8 0%, #f3e3c2 55%, #e8d3f5 100%)'
  },
  card: {
    width: '100%', maxWidth: 440, background: '#fffdf8', borderRadius: 28,
    padding: '36px 30px', boxShadow: '0 18px 50px rgba(90,60,20,.18)', textAlign: 'center',
    border: '1px solid #f0dfbd'
  },
  brand: { fontWeight: 800, fontSize: 26, color: '#1d6fb8', letterSpacing: 1 },
  title: { fontSize: 34, margin: '8px 0 4px', color: '#7a3b8f' },
  sub: { fontSize: 14, lineHeight: 1.9, color: '#6b543a', margin: '0 0 22px' },
  hint: { fontSize: 12, color: '#9a8468', marginTop: 18, lineHeight: 1.7 }
};
