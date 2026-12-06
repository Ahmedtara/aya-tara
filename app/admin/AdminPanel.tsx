'use client';
import { useEffect, useState } from 'react';

type Account = {
  id: number;
  username: string;
  display_name: string | null;
  child_name: string | null;
  phone: string | null;
  disabled: boolean;
  created_at: string;
};

type Progress = {
  games: Record<string, { plays: number; wins: number; stars: number; lastPlayed?: string }>;
  updated?: string;
};

function readProgress(username: string): Progress | null {
  try {
    const raw = localStorage.getItem('rightstep_progress_' + username);
    if (!raw) return null;
    const p = JSON.parse(raw);
    return p && typeof p === 'object' && p.games ? p : null;
  } catch { return null; }
}

function arNum(n: number) {
  return ('' + n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[+d]);
}

export default function AdminPanel() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [child, setChild] = useState('');
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState('');
  const [resetId, setResetId] = useState<number | null>(null);
  const [newPass, setNewPass] = useState('');
  const [editId, setEditId] = useState<number | null>(null);
  const [editName, setEditName] = useState('');
  const [editChild, setEditChild] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [progressTick, setProgressTick] = useState(0);

  async function load() {
    const res = await fetch('/api/admin/accounts');
    const data = await res.json();
    if (res.ok) setAccounts(data.accounts || []);
  }
  useEffect(() => { load(); }, []);
  // Re-read device progress when the panel regains focus (the child may
  // have just played on this same device).
  useEffect(() => {
    const onFocus = () => setProgressTick((t) => t + 1);
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const res = await fetch('/api/admin/accounts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, display_name: name, child_name: child, phone })
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'خطأ'); return; }
    setMsg('تم إنشاء الحساب بنجاح — يعمل فوراً، أعطِ وليّ الأمر بيانات الدخول.');
    setUsername(''); setPassword(''); setName(''); setChild(''); setPhone('');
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

  async function toggleDisabled(a: Account) {
    const res = await fetch(`/api/admin/accounts/${a.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ disabled: !a.disabled })
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'خطأ'); return; }
    setMsg(a.disabled ? 'تم تفعيل الحساب' : 'تم تعطيل الحساب — لن يستطيع صاحبه الدخول');
    load();
  }

  function startEdit(a: Account) {
    setEditId(a.id);
    setEditName(a.display_name || '');
    setEditChild(a.child_name || '');
    setEditPhone(a.phone || '');
  }

  async function saveEdit(a: Account) {
    const res = await fetch(`/api/admin/accounts/${a.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ display_name: editName, child_name: editChild, phone: editPhone })
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'خطأ'); return; }
    setMsg('تم حفظ التعديلات');
    setEditId(null);
    load();
  }

  function progressSummary(a: Account) {
    // Progress lives on the device where the child plays (localStorage);
    // on this device it is only visible if the child played here.
    // progressTick re-reads it when the panel regains focus.
    void progressTick;
    const p = readProgress(a.username);
    if (!p) return null;
    const list = Object.values(p.games);
    const played = list.length;
    const wins = list.reduce((s, g) => s + (g.wins || 0), 0);
    const stars = list.reduce((s, g) => s + (g.stars || 0), 0);
    const last = list.map((g) => g.lastPlayed || '').filter(Boolean).sort().pop();
    let lastTxt = '';
    if (last) { try { lastTxt = new Date(last).toLocaleDateString('ar-EG'); } catch { /* ignore */ } }
    return { played, wins, stars, lastTxt };
  }

  const input: React.CSSProperties = { padding: 10, borderRadius: 12, border: '2px solid #e8dcc3', width: '100%' };
  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <form onSubmit={create} style={{ display: 'grid', gap: 10, background: '#fffdf8', padding: 18, borderRadius: 18, border: '1px solid #f0dfbd' }}>
        <strong>إنشاء حساب ولي أمر جديد</strong>
        <p style={{ margin: 0, color: '#6b543a', fontSize: 14 }}>الحساب يعمل فوراً بعد إنشائه — لا توجد خطوة تفعيل، ويدخل وليّ الأمر من أي جهاز.</p>
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="اسم المستخدم — مثال: om_mohamed" required style={input} />
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="اسم ولي الأمر (اختياري)" style={input} />
        <input value={child} onChange={(e) => setChild(e.target.value)} placeholder="اسم الطفل" style={input} />
        <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="رقم هاتف ولي الأمر (اختياري)" style={input} />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="كلمة المرور (6 أحرف على الأقل)" required style={input} />
        <button type="submit" style={{ padding: 12, borderRadius: 14, border: 'none', background: '#1d6fb8', color: '#fff', fontWeight: 800 }}>إنشاء الحساب</button>
        {msg && <p style={{ margin: 0 }}>{msg}</p>}
      </form>

      <div style={{ display: 'grid', gap: 10 }}>
        <strong>الحسابات ({accounts.length})</strong>
        {accounts.length === 0 && <p style={{ color: '#6b543a' }}>لا توجد حسابات بعد.</p>}
        {accounts.map((a) => {
          const prog = progressSummary(a);
          return (
            <div key={a.id} style={{ background: '#fff', padding: 14, borderRadius: 14, display: 'grid', gap: 8, opacity: a.disabled ? 0.75 : 1 }}>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 700 }}>{a.username}</span>
                <span style={{ color: '#6b543a' }}>{a.display_name || ''}</span>
                {a.child_name && <span style={{ color: '#6b543a' }}>الطفل: {a.child_name}</span>}
                <span style={{
                  fontWeight: 800, fontSize: 13, padding: '2px 10px', borderRadius: 20,
                  background: a.disabled ? '#fdecea' : '#e7f6ec', color: a.disabled ? '#c0392b' : '#1e7d32'
                }}>{a.disabled ? 'معطّل' : 'مفعّل'}</span>
                <span style={{ flex: 1 }} />
                {editId === a.id ? (
                  <>
                    <button onClick={() => saveEdit(a)}>حفظ التعديلات</button>
                    <button onClick={() => setEditId(null)}>إلغاء</button>
                  </>
                ) : resetId === a.id ? (
                  <>
                    <input type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} placeholder="كلمة مرور جديدة" style={{ ...input, width: 180 }} />
                    <button onClick={() => reset(a.id)}>حفظ</button>
                    <button onClick={() => setResetId(null)}>إلغاء</button>
                  </>
                ) : (
                  <>
                    <button onClick={() => startEdit(a)}>تعديل</button>
                    <button onClick={() => setResetId(a.id)}>تغيير كلمة المرور</button>
                    <button onClick={() => toggleDisabled(a)}>{a.disabled ? 'تفعيل الحساب' : 'تعطيل الحساب'}</button>
                    <button onClick={() => remove(a.id)} style={{ color: '#c0392b' }}>حذف</button>
                  </>
                )}
              </div>
              {editId === a.id && (
                <div style={{ display: 'grid', gap: 8 }}>
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="اسم ولي الأمر" style={input} />
                  <input value={editChild} onChange={(e) => setEditChild(e.target.value)} placeholder="اسم الطفل" style={input} />
                  <input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="رقم الهاتف" style={input} />
                </div>
              )}
              <div style={{ fontSize: 14, color: '#6b543a' }}>
                {prog ? (
                  <>تطوّر الطفل: لعب {arNum(prog.played)} {prog.played === 1 ? 'لعبة' : 'ألعاب'}، أكمل {arNum(prog.wins)} {prog.wins === 1 ? 'مستوى' : 'مستويات'}، {arNum(prog.stars)} ⭐{prog.lastTxt ? `، آخر لعب: ${prog.lastTxt}` : ''}</>
                ) : (
                  <>تطوّر الطفل: لا يوجد تقدّم بعد — العب مع طفلك أولاً</>
                )}
                <span style={{ display: 'block', fontSize: 12 }}>التقدّم محفوظ على الجهاز الذي يلعب عليه الطفل، ويظهر هنا فقط إذا لعب على هذا الجهاز.</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
