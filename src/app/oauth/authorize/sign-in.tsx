"use client";

import { type FormEvent, useState } from "react";

export function ConnectSignIn({ googleHref, googleFailed }: { googleHref: string; googleFailed: boolean }) {
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(googleFailed ? "تعذر الدخول بحساب Google. جربي مرة ثانية." : "");
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSubmitting(true);
    setError("");
    const response = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) }).catch(() => null);
    if (response?.ok) return window.location.reload();
    setError(response?.status === 401 ? "البريد أو كلمة المرور غير صحيحة." : "تعذر الاتصال بالخادم. جربي بعد قليل.");
    setSubmitting(false);
  };
  return (
    <>
      <a className="btn quiet full-width auth-google" href={googleHref}>تسجيل الدخول بحساب Google Workspace</a>
      <div className="auth-divider"><span>أو</span></div>
      <form onSubmit={(event) => void submit(event)}>
        <label>البريد الإلكتروني<input name="email" type="email" autoComplete="email" required /></label>
        <label>كلمة المرور<input name="password" type="password" autoComplete="current-password" required /></label>
        {error && <div className="auth-error" role="alert">{error}</div>}
        <button className="btn primary full-width" disabled={submitting}>{submitting ? "جارٍ الدخول..." : "دخول"}</button>
      </form>
    </>
  );
}
