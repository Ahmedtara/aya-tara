'use client';
import { useEffect, useRef, useState } from 'react';

type ChildProfile = {
  guardian: string | null;
  relation: string | null;
  phone: string | null;
  email: string | null;
  child_name: string | null;
  age: string | null;
  gender: string | null;
  city: string | null;
  diagnosis: string | null;
  goal: string | null;
  concerns: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

type Account = {
  id: number;
  username: string;
  display_name: string | null;
  child_name: string | null;
  phone: string | null;
  disabled: boolean;
  created_at: string;
  profile?: ChildProfile | null;
};

type Inquiry = {
  id: number;
  user_id: number;
  parent_name: string | null;
  username: string;
  display_name: string | null;
  child_name: string | null;
  message: string;
  reply: string | null;
  reply_seen?: boolean;
  replied_at: string | null;
  created_at: string;
};

const PROFILE_LABELS: Array<[keyof ChildProfile, string]> = [
  ['guardian', 'اسم ولي الأمر'],
  ['relation', 'صلة القرابة'],
  ['phone', 'رقم الهاتف'],
  ['email', 'البريد الإلكتروني'],
  ['child_name', 'اسم الطفل'],
  ['age', 'عمر الطفل'],
  ['gender', 'جنس الطفل'],
  ['city', 'الولاية / المدينة'],
  ['diagnosis', 'التشخيص / نوع الإعاقة'],
  ['goal', 'الهدف الأهم من الطلب'],
  ['concerns', 'أبرز الملاحظات والمخاوف'],
  ['notes', 'ملاحظات إضافية'],
];

const EMPTY_PROFILE: Record<string, string> = {
  guardian: '', relation: '', phone: '', email: '', child_name: '', age: '',
  gender: '', city: '', diagnosis: '', goal: '', concerns: '', notes: '',
};

type Progress = {
  games: Record<string, { plays: number; wins: number; stars: number; lastPlayed?: string }>;
  updated?: string;
};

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
  // Child progress now comes from the server (fixed21), keyed by user
  // id — it shows from any device, not only the one the child played on.
  const [progressByUser, setProgressByUser] = useState<Record<number, Progress['games']>>({});
  // Notifications: parent inquiries + admin replies (fixed20).
  const [inquiries, setInquiries] = useState<Inquiry[]>([]);
  // Notification badges (fixed23): per-account count of UNANSWERED
  // inquiries from the server, plus the total pending count.
  const [pendingByUser, setPendingByUser] = useState<Record<number, number>>({});
  const [totalPending, setTotalPending] = useState(0);
  const [replyText, setReplyText] = useState<Record<number, string>>({});
  const [inqMsg, setInqMsg] = useState('');
  // بطاقة استفسار مفتوحة (fixed25): الضغط على أي استفسار يفتح عرضه
  // التفصيلي مع صندوق الرد — فلا يحتاج الأدمن للبحث عن مكان الرد.
  const [openInqId, setOpenInqId] = useState<number | null>(null);
  // Child-profile editing by the admin only (fixed20): the parent can
  // never edit their child's data themselves.
  const [profileEditId, setProfileEditId] = useState<number | null>(null);
  const [profileEdit, setProfileEdit] = useState<Record<string, string>>(EMPTY_PROFILE);
  // Skeleton loading (fixed26): until the first load finishes the panel
  // shows placeholder cards instead of «0 حسابات / لا توجد استفسارات»,
  // which used to look like the data was really empty for several
  // seconds. Later refreshes keep the current content on screen.
  const [initialLoading, setInitialLoading] = useState(true);
  // In-flight guard (fixed26): load() runs on mount, on window focus and
  // after every action; without this, overlapping calls duplicated the
  // same four requests.
  const loadingRef = useRef(false);

  async function load() {
    if (loadingRef.current) return;
    loadingRef.current = true;
    // Parallel requests (fixed26): accounts, inquiries, notification
    // counts and child progress are independent, so they now run at the
    // same time instead of one after another — the panel fills in after
    // roughly the slowest single request, not the sum of all four.
    // allSettled keeps one failing request from hiding the others.
    const getJson = async (url: string) => {
      const res = await fetch(url);
      const data = await res.json().catch(() => null);
      return { ok: res.ok, data };
    };
    try {
      const [accountsRes, inquiriesRes, countsRes, progressRes] = await Promise.allSettled([
        getJson('/api/admin/accounts'),
        getJson('/api/inquiries'),
        // Notification counts from the server (fixed23) — refresh on
        // every load and after every reply, so badges never go stale.
        getJson('/api/inquiries/counts'),
        getJson('/api/child-progress?all=1'),
      ]);
      if (accountsRes.status === 'fulfilled' && accountsRes.value.ok) {
        setAccounts(accountsRes.value.data?.accounts || []);
      }
      if (inquiriesRes.status === 'fulfilled' && inquiriesRes.value.ok) {
        setInquiries(inquiriesRes.value.data?.inquiries || []);
      }
      if (countsRes.status === 'fulfilled' && countsRes.value.ok) {
        setPendingByUser(countsRes.value.data?.by_user || {});
        setTotalPending(countsRes.value.data?.total_pending || 0);
      }
      if (progressRes.status === 'fulfilled' && progressRes.value.ok) {
        setProgressByUser(progressRes.value.data?.progress || {});
      }
    } finally {
      loadingRef.current = false;
      setInitialLoading(false);
    }
  }

  async function sendReply(inq: Inquiry) {
    const text = (replyText[inq.id] || '').trim();
    if (!text) { setInqMsg('اكتب الرد أولاً'); return; }
    const res = await fetch(`/api/inquiries/${inq.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reply: text })
    });
    const data = await res.json();
    if (!res.ok) { setInqMsg(data.error || 'خطأ'); return; }
    setInqMsg('تم إرسال الرد — سيظهر لولي الأمر في قسم الإشعارات.');
    setReplyText((t) => ({ ...t, [inq.id]: '' }));
    load();
  }

  function startProfileEdit(a: Account) {
    const p = a.profile || null;
    const v: Record<string, string> = { ...EMPTY_PROFILE };
    if (p) {
      (Object.keys(EMPTY_PROFILE) as Array<keyof typeof EMPTY_PROFILE>).forEach((k) => {
        v[k] = (p as unknown as Record<string, string | null>)[k] || '';
      });
    }
    setProfileEdit(v);
    setProfileEditId(a.id);
  }

  async function saveProfileEdit(a: Account) {
    const res = await fetch(`/api/child-profile?user_id=${a.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(profileEdit)
    });
    const data = await res.json();
    if (!res.ok) { setMsg(data.error || 'خطأ'); return; }
    setMsg('تم حفظ بيانات الطفل — ستظهر فوراً عند ولي الأمر.');
    setProfileEditId(null);
    load();
  }
  useEffect(() => { load(); }, []);
  // Re-fetch progress from the server when the panel regains focus (the
  // child may have just played on any device).
  useEffect(() => {
    const onFocus = () => load();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);
  // جرس الإشعارات الثابت (fixed25): تحديث عدد الاستفسارات بلا رد كل
  // ٣٠ ثانية دون إعادة تحميل كل شيء، فيظهر الاستفسار الجديد في الجرس.
  async function refreshCounts() {
    try {
      const cres = await fetch('/api/inquiries/counts');
      const cdata = await cres.json();
      if (cres.ok) {
        setPendingByUser(cdata.by_user || {});
        setTotalPending(cdata.total_pending || 0);
      }
    } catch { /* ignore */ }
  }
  useEffect(() => {
    const t = setInterval(refreshCounts, 30000);
    return () => clearInterval(t);
  }, []);
  // إذا وصل الأدمن من جرس المنصة (/admin#notifications)، انتقل إلى قسم الإشعارات.
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#notifications') {
      const t = setTimeout(() => {
        document.getElementById('notifications')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 400);
      return () => clearTimeout(t);
    }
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
    // Progress lives on the server now (fixed21); it is fetched in
    // load() and shows here from any device the child played on.
    const games = progressByUser[a.id];
    if (!games) return null;
    const list = Object.values(games);
    const played = list.filter((g) => (g.plays || 0) > 0).length;
    const wins = list.reduce((s, g) => s + (g.wins || 0), 0);
    const stars = list.reduce((s, g) => s + (g.stars || 0), 0);
    const last = list.map((g) => g.lastPlayed || '').filter(Boolean).sort().pop();
    let lastTxt = '';
    if (last) { try { lastTxt = new Date(last).toLocaleDateString('ar-EG'); } catch { /* ignore */ } }
    return { played, wins, stars, lastTxt };
  }

  const input: React.CSSProperties = { padding: 10, borderRadius: 12, border: '2px solid #e8dcc3', width: '100%' };

  // بطاقة استفسار قابلة للضغط (fixed25): الضغط عليها يفتح عرضاً تفصيلياً
  // (اسم ولي الأمر، اسم الطفل، التاريخ، النص الكامل) مع صندوق رد كبير
  // وزر «إرسال الرد» في نفس المكان. تُستخدم في قسم الإشعارات وتحت كل
  // حساب، فالرد موجود وظاهر ويعمل في كل مكان يظهر فيه الاستفسار.
  function inquiryCard(inq: Inquiry) {
    const open = openInqId === inq.id;
    const name = inq.display_name || inq.parent_name || inq.username;
    const preview = inq.message.length > 90 ? inq.message.slice(0, 90) + '…' : inq.message;
    return (
      <div
        key={inq.id}
        onClick={() => setOpenInqId(open ? null : inq.id)}
        style={{
          background: '#fff', padding: 14, borderRadius: 14, display: 'grid', gap: 8,
          border: inq.reply ? '1px solid #f0dfbd' : '2px solid #d32f2f', cursor: 'pointer',
        }}
      >
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <strong>{name}</strong>
          {inq.child_name && <span style={{ color: '#6b543a' }}>الطفل: {inq.child_name}</span>}
          <span style={{ fontSize: 13, color: '#6b543a' }}>{new Date(inq.created_at).toLocaleString('ar-EG')}</span>
          <span style={{ flex: 1 }} />
          {inq.reply
            ? <span style={{ fontWeight: 800, fontSize: 13, background: '#e7f6ec', color: '#1e7d32', padding: '2px 10px', borderRadius: 20 }}>تم الرد عليه ✓</span>
            : <span style={{ fontWeight: 800, fontSize: 13, background: '#fdecea', color: '#c0392b', padding: '2px 10px', borderRadius: 20 }}>بانتظار الرد</span>}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); setOpenInqId(open ? null : inq.id); }}
            style={{ padding: '8px 16px', borderRadius: 12, border: 'none', background: inq.reply ? '#6b543a' : '#d32f2f', color: '#fff', fontWeight: 800, cursor: 'pointer' }}
          >{open ? 'إغلاق' : (inq.reply ? 'عرض الرد' : 'رد')}</button>
        </div>
        <div>{open ? inq.message : preview}</div>
        {open && (
          <div style={{ display: 'grid', gap: 8, borderTop: '1px solid #f0dfbd', paddingTop: 10 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ fontSize: 14, color: '#6b543a' }}>
              ولي الأمر: {name}{inq.child_name ? ` — الطفل: ${inq.child_name}` : ''} — أُرسل في: {new Date(inq.created_at).toLocaleString('ar-EG')}
            </div>
            {inq.reply ? (
              <div style={{ background: '#e7f6ec', borderRadius: 10, padding: 10 }}>
                <strong>ردّك:</strong> {inq.reply}
                {inq.replied_at && <span style={{ display: 'block', fontSize: 12, color: '#6b543a' }}>{new Date(inq.replied_at).toLocaleString('ar-EG')}</span>}
              </div>
            ) : (
              <>
                <textarea
                  value={replyText[inq.id] || ''}
                  onChange={(e) => setReplyText((t) => ({ ...t, [inq.id]: e.target.value }))}
                  placeholder="اكتب ردّك لولي الأمر هنا…"
                  rows={4}
                  style={{ ...input, resize: 'vertical', fontSize: 15, minHeight: 90 }}
                />
                <div><button onClick={() => sendReply(inq)} style={{ padding: '12px 24px', borderRadius: 12, border: 'none', background: '#1d6fb8', color: '#fff', fontWeight: 800, fontSize: 15, cursor: 'pointer' }}>إرسال الرد</button></div>
              </>
            )}
          </div>
        )}
      </div>
    );
  }

  // Placeholder cards shown while the first load is in flight (fixed26).
  const skeleton = (rows: number) => (
    <div aria-hidden="true" style={{ display: 'grid', gap: 10 }}>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} style={{ background: '#fff', padding: 14, borderRadius: 14, display: 'grid', gap: 8 }}>
          <div style={{ height: 16, width: '45%', borderRadius: 8, background: '#eadfc6', animation: 'rsPulse 1.2s ease-in-out infinite' }} />
          <div style={{ height: 13, width: '75%', borderRadius: 8, background: '#f3ead3', animation: 'rsPulse 1.2s ease-in-out infinite' }} />
          <div style={{ height: 13, width: '60%', borderRadius: 8, background: '#f3ead3', animation: 'rsPulse 1.2s ease-in-out infinite' }} />
        </div>
      ))}
    </div>
  );

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <style>{'@keyframes rsPulse { 0%,100% { opacity: 1; } 50% { opacity: .45; } }'}</style>
      {/* ===== جرس الإشعارات الثابت (fixed25): لاصق أعلى الصفحة، يعرض
         إجمالي الاستفسارات بلا رد؛ الضغط عليه ينتقل إلى قسم الإشعارات ===== */}
      <div style={{ position: 'sticky', top: 0, zIndex: 50, display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0' }}>
        <button
          type="button"
          onClick={() => document.getElementById('notifications')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
          title="الإشعارات — استفسارات أولياء الأمور"
          aria-label="الإشعارات"
          style={{ position: 'relative', width: 48, height: 48, borderRadius: '50%', border: '2px solid #bfe3ec', background: '#fff', cursor: 'pointer', fontSize: 22, lineHeight: 1, boxShadow: '0 4px 10px rgba(30,58,95,.14)' }}
        >
          🔔
          {totalPending > 0 && (
            <span style={{ position: 'absolute', top: -8, insetInlineEnd: -8, background: '#d32f2f', color: '#fff', fontWeight: 800, fontSize: 13, minWidth: 26, height: 26, lineHeight: '26px', textAlign: 'center', borderRadius: 999, padding: '0 8px', border: '2px solid #fff' }}>{arNum(totalPending)}</span>
          )}
        </button>
        <span style={{ fontSize: 14, color: '#6b543a' }}>
          {initialLoading ? 'جاري تحميل الحسابات والاستفسارات…' : totalPending > 0 ? `لديك ${arNum(totalPending)} ${totalPending === 1 ? 'استفسار' : 'استفسارات'} بلا رد — اضغط على الجرس لعرضها` : 'لا توجد استفسارات بلا رد'}
        </span>
      </div>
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

      {/* ===== الإشعارات: استفسارات أولياء الأمور والرد عليها (fixed20) ===== */}
      <div id="notifications" style={{ display: 'grid', gap: 10, background: '#fffdf8', padding: 18, borderRadius: 18, border: '1px solid #f0dfbd' }}>
        <strong>
          الإشعارات — استفسارات أولياء الأمور ({inquiries.length})
          {totalPending > 0 && (
            <span style={{
              display: 'inline-block', background: '#d32f2f', color: '#fff', fontWeight: 800,
              fontSize: 13, minWidth: 26, height: 26, lineHeight: '26px', textAlign: 'center',
              borderRadius: 999, padding: '0 8px', marginInlineStart: 8, verticalAlign: 'middle'
            }}>{arNum(totalPending)}</span>
          )}
          {totalPending > 0 ? ` — ${totalPending} بانتظار الرد` : ''}
        </strong>
        <p style={{ margin: 0, color: '#6b543a', fontSize: 14 }}>كل استفسار يكتبه وليّ أمر يظهر هنا باسمه ونصّه — اضغط على أي استفسار لفتحه وقراءته كاملاً والرد عليه من نفس المكان، فيصل الرد إلى قسم «الإشعارات» عند ولي الأمر.</p>
        {inqMsg && <p style={{ margin: 0 }}>{inqMsg}</p>}
        {initialLoading ? skeleton(2) : inquiries.length === 0 && <p style={{ margin: 0, color: '#6b543a' }}>لا توجد استفسارات بعد.</p>}
        {inquiries.map((inq) => inquiryCard(inq))}
      </div>

      <div style={{ display: 'grid', gap: 10 }}>
        <strong>الحسابات ({accounts.length})</strong>
        {initialLoading ? skeleton(2) : accounts.length === 0 && <p style={{ color: '#6b543a' }}>لا توجد حسابات بعد.</p>}
        {accounts.map((a) => {
          const prog = progressSummary(a);
          // Notification badge (fixed23): unanswered inquiries of this
          // parent, counted on the server — red badge + «استفسار جديد».
          const pending = pendingByUser[a.id] || 0;
          // استفسارات وليّ الأمر هذا (fixed25): تُعرض تحت حسابه كبطاقات
          // قابلة للضغط مع صندوق الرد في نفس المكان.
          const myInqs = inquiries.filter((i) => i.user_id === a.id);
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
                {pending > 0 && (
                  <>
                    <span style={{
                      display: 'inline-block', background: '#d32f2f', color: '#fff', fontWeight: 800,
                      fontSize: 13, minWidth: 26, height: 26, lineHeight: '26px', textAlign: 'center',
                      borderRadius: 999, padding: '0 8px'
                    }}>{arNum(pending)}</span>
                    <span style={{ fontWeight: 800, fontSize: 13, color: '#d32f2f' }}>🔔 استفسار جديد</span>
                  </>
                )}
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
                <span style={{ display: 'block', fontSize: 12 }}>التقدّم محفوظ على الخادم، ويظهر هنا من أي جهاز يلعب عليه الطفل.</span>
              </div>
              {/* بيانات الطفل المرسلة من الاستمارة — التعديل للأدمن فقط (fixed20) */}
              <div style={{ fontSize: 14 }}>
                {a.profile ? (
                  <>
                    <strong>بيانات الطفل (من الاستمارة):</strong>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 14px', color: '#6b543a', marginTop: 6 }}>
                      {PROFILE_LABELS.map(([key, label]) => {
                        const v = a.profile ? (a.profile as unknown as Record<string, string | null>)[key] : null;
                        if (!v) return null;
                        return <span key={key}><strong style={{ color: '#3d2c17' }}>{label}:</strong> {v}</span>;
                      })}
                    </div>
                    <div style={{ fontSize: 12, color: '#6b543a', marginTop: 4 }}>
                      أُرسلت في: {new Date(a.profile.created_at).toLocaleString('ar-EG')}
                      {a.profile.updated_at && a.profile.updated_at !== a.profile.created_at ? ` — آخر تعديل: ${new Date(a.profile.updated_at).toLocaleString('ar-EG')}` : ''}
                    </div>
                  </>
                ) : (
                  <span style={{ color: '#6b543a' }}>بيانات الطفل: لم يرسل وليّ الأمر الاستمارة بعد.</span>
                )}
                {profileEditId === a.id ? (
                  <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
                    {PROFILE_LABELS.map(([key, label]) => (
                      <input key={key} value={profileEdit[key] || ''} onChange={(e) => setProfileEdit((v) => ({ ...v, [key]: e.target.value }))} placeholder={label} style={input} />
                    ))}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={() => saveProfileEdit(a)}>حفظ بيانات الطفل</button>
                      <button onClick={() => setProfileEditId(null)}>إلغاء</button>
                    </div>
                  </div>
                ) : (
                  a.profile && <div style={{ marginTop: 8 }}><button onClick={() => startProfileEdit(a)}>تعديل بيانات الطفل</button></div>
                )}
              </div>
              {/* استفسارات وليّ الأمر تحت حسابه (fixed25): بطاقات قابلة
                 للضغط تفتح التفاصيل مع صندوق الرد في نفس المكان. */}
              <div style={{ fontSize: 14, display: 'grid', gap: 8 }}>
                <strong>استفسارات وليّ الأمر ({myInqs.length}):</strong>
                {myInqs.length === 0
                  ? <span style={{ color: '#6b543a' }}>لا توجد استفسارات من وليّ الأمر هذا بعد.</span>
                  : myInqs.map((inq) => inquiryCard(inq))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
