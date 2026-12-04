'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setBusy(true);
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: username.trim(), password })
    });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) {
      setError(data.error || 'اسم المستخدم أو كلمة المرور غير صحيحة');
      return;
    }
    router.push('/app');
    router.refresh();
  }

  return (
    <form onSubmit={submit} style={{ display: 'grid', gap: 12, textAlign: 'right' }}>
      <label style={label}>اسم المستخدم
        <input value={username} onChange={(e) => setUsername(e.target.value)}
          placeholder="مثال: om_mohamed" required autoComplete="username" style={input} />
      </label>
      <label style={label}>كلمة المرور
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
          placeholder="••••••••" required autoComplete="current-password" style={input} />
      </label>
      {error && <p style={{ color: '#c0392b', margin: 0, fontSize: 14 }}>{error}</p>}
      <button type="submit" disabled={busy} style={btn}>
        {busy ? 'جارٍ تسجيل الدخول…' : 'تسجيل الدخول'}
      </button>
    </form>
  );
}

const label: React.CSSProperties = { fontWeight: 700, fontSize: 14, display: 'grid', gap: 6 };
const input: React.CSSProperties = {
  padding: '12px 14px', borderRadius: 14, border: '2px solid #e8dcc3',
  background: '#fff', fontSize: 16, width: '100%'
};
const btn: React.CSSProperties = {
  padding: '13px', borderRadius: 16, border: 'none', fontSize: 17, fontWeight: 800,
  color: '#fff', background: 'linear-gradient(135deg, #1d6fb8, #7a3b8f)', marginTop: 4
};
