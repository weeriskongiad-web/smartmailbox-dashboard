"use client";

import { useState } from "react";
import { IconLock } from "@/components/icons";

export default function LoginPage() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        window.location.href = "/";
        return;
      }
      const j = await res.json().catch(() => ({}));
      setError(j.error || "เข้าสู่ระบบไม่สำเร็จ");
    } catch {
      setError("เชื่อมต่อเซิร์ฟเวอร์ไม่ได้");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="login-wrap">
      <form className="card login-card" onSubmit={submit}>
        <div className="brand">
          <div className="brand-icon">📬</div>
          <div>
            <div className="brand-name">Smart Mailbox</div>
            <div className="brand-sub">เข้าสู่ระบบเพื่อดูแดชบอร์ด</div>
          </div>
        </div>

        <div className="field">
          <label htmlFor="pw">รหัสผ่าน</label>
          <input
            id="pw"
            className="input"
            type="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {error && <div className="form-error" role="alert">{error}</div>}

        <button className="btn primary" style={{ width: "100%", padding: "12px" }} disabled={busy || !password}>
          <IconLock /> {busy ? "กำลังตรวจสอบ..." : "เข้าสู่ระบบ"}
        </button>
      </form>
    </main>
  );
}
