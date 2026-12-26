import React, { useEffect, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ArrowRight, Loader2, LockKeyhole, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import { supabase } from '../../lib/supabase';

type AuthGateProps = {
  children: (context: { userId: string; organizationId: string; storeId: string }) => ReactNode;
};

export function AuthGate({ children }: AuthGateProps) {
  const [session, setSession] = useState<Session | null>(null);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [storeId, setStoreId] = useState<string | null>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let mounted = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => {
      if (!mounted) return;
      if (sessionError) setError(sessionError.message);
      setSession(data.session);
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) { setOrganizationId(null); setStoreId(null); }
    });
    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!session?.user.id) {
      setOrganizationId(null);
      setStoreId(null);
      return;
    }
    let active = true;
    setLoading(true);
    const resolveWorkspace = async () => {
      let lastError: string | null = null;
      for (let attempt = 0; attempt < 5; attempt += 1) {
        const { data, error: membershipError } = await supabase
          .from('organization_members')
          .select('organization_id')
          .eq('user_id', session.user.id)
          .limit(1)
          .maybeSingle();
        if (!active) return;
        if (data?.organization_id) {
          const { data: store, error: storeError } = await supabase
            .from('stores')
            .select('id')
            .eq('organization_id', data.organization_id)
            .limit(1)
            .maybeSingle();
          if (!active) return;
          if (store?.id) {
            setOrganizationId(data.organization_id);
            setStoreId(store.id);
            setError('');
            setLoading(false);
            return;
          }
          lastError = storeError?.message ?? 'لم يتم إنشاء متجر افتراضي لهذا الحساب.';
        }
        lastError = membershipError?.message ?? 'لم يتم إنشاء مساحة العمل بعد.';
        await new Promise((resolve) => window.setTimeout(resolve, 350));
      }
      if (!active) return;
      setError(`تعذر العثور على مساحة عمل لهذا الحساب. ${lastError ?? ''}`);
      setLoading(false);
    };
    void resolveWorkspace();
    return () => { active = false; };
  }, [session?.user.id]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              full_name: fullName.trim(),
              organization_name: organizationName.trim(),
            },
          },
        });
        if (authError) throw authError;
        if (!data.session) {
          setNotice('تم إنشاء الحساب. افتح رسالة التأكيد في بريدك الإلكتروني، ثم سجّل الدخول.');
        } else {
          setNotice('تم إنشاء الحساب ومساحة العمل بنجاح.');
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (authError) throw authError;
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'تعذر إكمال العملية.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#f7f8fc] text-slate-600">
        <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600" />
          <span className="text-sm">جارٍ تجهيز مساحة العمل الآمنة…</span>
        </div>
      </div>
    );
  }

  if (session && organizationId && storeId) {
    return (
      <div className="min-h-screen">
        <div className="fixed right-4 top-3 z-[100] flex items-center gap-3 rounded-full border border-slate-200 bg-white/95 px-3 py-2 text-xs shadow-sm backdrop-blur">
          <span className="hidden max-w-[180px] truncate text-slate-600 sm:inline">{session.user.email}</span>
          <button
            type="button"
            onClick={() => void supabase.auth.signOut()}
            className="font-semibold text-slate-700 transition hover:text-blue-700"
          >
            تسجيل الخروج
          </button>
        </div>
        {children({ userId: session.user.id, organizationId, storeId })}
      </div>
    );
  }

  if (session && (!organizationId || !storeId)) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#f7f8fc] p-6">
        <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-xl shadow-slate-200/60">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-700"><ShieldCheck /></div>
          <h1 className="text-xl font-semibold text-slate-900">مساحة العمل لم تجهز بعد</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">{error || 'جارٍ البحث عن مساحة العمل المرتبطة بحسابك.'}</p>
          <button onClick={() => window.location.reload()} className="mt-5 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700">إعادة المحاولة</button>
          <button onClick={() => void supabase.auth.signOut()} className="mr-3 mt-5 text-sm text-slate-500 hover:text-slate-800">تسجيل الخروج</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen overflow-hidden bg-[#f7f8fc] px-5 py-10 text-slate-900">
      <div className="mx-auto grid min-h-[calc(100vh-5rem)] w-full max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_.95fr]">
        <section className="hidden lg:block">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-sm"><Sparkles className="h-3.5 w-3.5" /> OrderFlow workspace</div>
          <h1 className="mt-7 max-w-xl text-5xl font-semibold leading-[1.12] tracking-tight">كل طلبات متجرك، في مكان واحد.</h1>
          <p className="mt-5 max-w-lg text-base leading-8 text-slate-500">إدارة الطلبات والعملاء والمنتجات والمخزون، مع مساحة عمل خاصة بحسابك ومزامنة آمنة عبر السحابة.</p>
          <div className="mt-10 flex items-center gap-3 text-sm text-slate-500"><ShieldCheck className="h-5 w-5 text-emerald-600" /> حماية بيانات كل متجر بسياسات وصول مستقلة.</div>
        </section>
        <section className="mx-auto w-full max-w-md rounded-[28px] border border-slate-200 bg-white p-7 shadow-2xl shadow-slate-200/70 sm:p-9">
          <div className="mb-7 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 text-white shadow-lg shadow-blue-600/20"><Sparkles /></div>
          <h2 className="text-2xl font-semibold tracking-tight">{mode === 'signin' ? 'مرحبًا بعودتك' : 'أنشئ مساحة عملك'}</h2>
          <p className="mt-2 text-sm text-slate-500">{mode === 'signin' ? 'سجّل الدخول للمتابعة إلى لوحة متجرك.' : 'حساب واحد ينشئ لك مؤسسة ومتجرًا تلقائيًا.'}</p>
          <form onSubmit={submit} className="mt-7 space-y-4">
            {mode === 'signup' && <>
              <label className="block text-xs font-semibold text-slate-600">الاسم الكامل<input required value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50" placeholder="اسمك" /></label>
              <label className="block text-xs font-semibold text-slate-600">اسم المؤسسة أو المتجر<input required value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50" placeholder="متجري" /></label>
            </>}
            <label className="block text-xs font-semibold text-slate-600"><span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" /> البريد الإلكتروني</span><input required type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50" placeholder="name@example.com" /></label>
            <label className="block text-xs font-semibold text-slate-600"><span className="inline-flex items-center gap-1.5"><LockKeyhole className="h-3.5 w-3.5" /> كلمة المرور</span><input required minLength={8} type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-4 focus:ring-blue-50" placeholder="8 أحرف على الأقل" /></label>
            {error && <p role="alert" className="rounded-xl border border-red-100 bg-red-50 px-3 py-2.5 text-xs leading-5 text-red-700">{error}</p>}
            {notice && <p role="status" className="rounded-xl border border-emerald-100 bg-emerald-50 px-3 py-2.5 text-xs leading-5 text-emerald-700">{notice}</p>}
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
              {mode === 'signin' ? 'تسجيل الدخول' : 'إنشاء الحساب'}
            </button>
          </form>
          <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
            {mode === 'signin' ? 'ليس لديك حساب؟' : 'لديك حساب بالفعل؟'}{' '}
            <button onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setNotice(''); }} className="font-semibold text-blue-700 hover:text-blue-900">{mode === 'signin' ? 'إنشاء حساب' : 'تسجيل الدخول'}</button>
          </div>
          <p className="mt-5 text-center text-[11px] leading-5 text-slate-400">اتصال آمن عبر Supabase Auth. لا نطلب منك مفاتيح أو بيانات سرية إضافية.</p>
        </section>
      </div>
    </div>
  );
}
