"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabase";

export default function Daftar() {
  const [f, setF] = useState({ username: "", password: "", confirm: "" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState("");
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const username = f.username.trim().replace(/\s+/g, " ");
    if (username.length < 3 || username.length > 20 || !/^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$/.test(username)) return setMsg("Username 3-20 karakter: huruf, angka, spasi, atau garis bawah (_).");
    if (f.password.length < 6) return setMsg("Kata sandi minimal 6 karakter.");
    if (f.password !== f.confirm) return setMsg("Konfirmasi kata sandi tidak sama.");
    setBusy(true);
    try {
      const response = await fetch("/api/daftar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password: f.password }),
      });
      const result: { error?: string; access_token?: string; refresh_token?: string; recovery_code?: string } = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMsg(result.error ?? "Pendaftaran gagal.");
        return;
      }
      if (!result.access_token || !result.refresh_token || !result.recovery_code) {
        setMsg("Server tidak mengembalikan sesi masuk atau kode pemulihan yang valid.");
        return;
      }
      const { error } = await supabase.auth.setSession({
        access_token: result.access_token,
        refresh_token: result.refresh_token,
      });
      if (error) {
        setMsg(`Akun berhasil dibuat, tetapi gagal masuk: ${error.message}`);
        return;
      }
      setRecoveryCode(result.recovery_code);
    } catch {
      setMsg("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (recoveryCode) {
    return (
      <main className="wrap">
        <div className="card login">
          <h1>Simpan kode pemulihan</h1>
          <p>Kode ini hanya ditampilkan sekali. Simpan di tempat aman; siapa pun yang memilikinya dapat mengatur ulang kata sandi akunmu.</p>
          <code style={{ display: "block", overflowWrap: "anywhere", padding: 12, marginBottom: 16, background: "var(--bg)" }}>{recoveryCode}</code>
          <button className="btn" type="button" onClick={() => { window.location.href = "/"; }}>Saya sudah menyimpan kode</button>
        </div>
      </main>
    );
  }

  return (
    <main className="wrap">
      <form className="card login" onSubmit={submit}>
        <h1>Buat akun</h1>
        <p>Daftar cukup dengan username dan kata sandi.</p>
        <div className="field">
          <label htmlFor="u">Username</label>
          <input id="u" required autoComplete="username" placeholder="mis. Fauzan Adhi" value={f.username} onChange={set("username")} />
        </div>
        <div className="field">
          <label htmlFor="p">Kata sandi</label>
          <input id="p" type="password" required autoComplete="new-password" value={f.password} onChange={set("password")} />
        </div>
        <div className="field">
          <label htmlFor="c">Konfirmasi kata sandi</label>
          <input id="c" type="password" required autoComplete="new-password" value={f.confirm} onChange={set("confirm")} />
        </div>
        {msg && <p className="err" role="alert">{msg}</p>}
        <button className="btn" disabled={busy}>{busy ? "Membuat akun..." : "Daftar"}</button>
        <p className="alt">Sudah punya akun? <a href="/">Masuk</a></p>
      </form>
    </main>
  );
}
