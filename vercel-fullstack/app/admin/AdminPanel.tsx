'use client';
import { useEffect, useState } from 'react';

type Account = { id: number; username: string; display_name: string | null; created_at: string };

export default function AdminPanel() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const [resetId, setResetId] = useState<number | null>(null);
  const [newPass, setNewPass] = useState('');

  async function load() {
    const res = await fetch('/api/admin/accounts');
    const data = await res.json();
    if (res.ok) setAccounts(data.accounts || []);
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/admin/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, display_name: name })
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'خطأ'); return; }
    setMsg('تم إنشاء الحساب بنجاح');
    setUsername(''); setPassword(''); setName('');
    load();
  }

  async function remove(id: number) {
    if (!confirm('حذف هذا الحساب نهائياً؟')) return;
    await fetch(`/api/admin/accounts/${id}`, { method: 'DELETE' });
    load();
  }

  async function reset(id: number) {
    const res = await fetch(`/api/admin/accounts/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: newPass })
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'خطأ'); return; }
    setMsg('تم تغيير كلمة المرور');
    setResetId(null); setNewPass('');
  }

  const input: React.CSSProperties = { padding: 10, borderRadius: 12, border: '2px solid #e8dcc3', width: '100%' };
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <form onSubmit={create} style={{ display: 'grid', gap: 10, background: '#fffdf8', padding: 18, borderRadius: 18, border: '1px solid #f0dfbd' }}>
        <strong>إنشاء حساب ولي أمر جديد</strong>
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="اسم المستخدم — مثال: om_mohamed" required style={input} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم ولي الأمر (اختياري)" style={input} />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="كلمة المرور (6 أحرف على الأقل)" required style={input} />
        <button type="submit" style={{ padding: 12, borderRadius: 14, border: 'none', background: '#1d6fb8', color: '#fff', fontWeight: 800 }}>إنشاء الحساب</button>
        {msg && <p style={{ margin: 0 }}>{msg}</p>}
      </form>

      <div style={{ display: 'grid', gap: 10 }}>
        <strong>الحسابات ({accounts.length})</strong>
        {accounts.length === 0 && <p style={{ color: '#6b543a' }}>لا توجد حسابات بعد.</p>}
        {accounts.map((a) => (
          <div key={a.id} style={{ background: '#fff', padding: 14, borderRadius: 14, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 700 }}>{a.username}</span>
            <span style={{ color: '#6b543a' }}>{a.display_name || ''}</span>
            <span style={{ flex: 1 }} />
            {resetId === a.id ? (
              <>
                <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="كلمة مرور جديدة" style={{ ...input, width: 180 }} />
                <button onClick={() => reset(a.id)}>حفظ</button>
                <button onClick={() => setResetId(null)}>إلغاء</button>
              </>
            ) : (
              <>
                <button onClick={() => setResetId(a.id)}>تغيير كلمة المرور</button>
                <button onClick={() => remove(a.id)} style={{ color: '#c0392b' }}>حذف</button>
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
