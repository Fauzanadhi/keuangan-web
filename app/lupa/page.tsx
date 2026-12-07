"use client";

import { useState } from "react";

type RecoveryMethod = "code" | "email";

export default function Lupa() {
  const [method, setMethod] = useState<RecoveryMethod>("code");
  const [username, setUsername] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState("");
  const [emailDone, setEmailDone] = useState(false);
  const [newRecoveryCode, setNewRecoveryCode] = useState("");
  const [recoveryWarning, setRecoveryWarning] = useState("");
  const [busy, setBusy] = useState(false);

  async function recoverWithCode(event: React.FormEvent) {
    event.preventDefault();
    setMsg("");
    if (password.length < 6) return setMsg("Kata sandi minimal 6 karakter.");
    if (password !== confirm) return setMsg("Konfirmasi kata sandi tidak sama.");
    setBusy(true);
    try {
      const response = await fetch("/api/pulihkan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, recoveryCode, password }),
      });
      const result: { error?: string; recovery_code?: string; warning?: string } = await response.json().catch(() => ({}));
      if (!response.ok) {
        setMsg(result.error ?? "Pemulihan kata sandi gagal.");
        return;
      }
      if (!result.recovery_code) {
        setMsg("Kata sandi diproses, tetapi kode pemulihan baru tidak tersedia. Hubungi pengelola.");
        return;
      }
      setRecoveryWarning(result.warning ?? "");
      setNewRecoveryCode(result.recovery_code);
    } catch {
      setMsg("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  async function recoverWithEmail(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMsg("");
    try {
      const response = await fetch("/api/lupa", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier: email }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) setEmailDone(true);
      else setMsg(result.error ?? "Terjadi kesalahan, coba lagi.");
    } catch {
      setMsg("Tidak dapat terhubung ke server. Coba lagi.");
    } finally {
      setBusy(false);
    }
  }

  if (newRecoveryCode)
    return (
      <main className="wrap">
        <div className="card login">
          <h1>Kata sandi diperbarui</h1>
          <p>{recoveryWarning || "Simpan kode pemulihan baru di tempat aman. Kode sebelumnya sudah tidak berlaku."}</p>
          <code style={{ display: "block", overflowWrap: "anywhere", padding: 12, marginBottom: 16, background: "var(--bg)" }}>{newRecoveryCode}</code>
          <a className="btn" style={{ display: "block", textAlign: "center", textDecoration: "none" }} href="/">Kembali ke halaman masuk</a>
        </div>
      </main>
    );

  if (emailDone)
    return (
      <main className="wrap">
        <div className="card login">
          <h1>Cek email kamu</h1>
          <p>Jika akun memiliki email, tautan untuk membuat kata sandi baru akan dikirim ke email tersebut.</p>
          <a className="btn" style={{ display: "block", textAlign: "center", textDecoration: "none" }} href="/">Kembali ke halaman masuk</a>
        </div>
      </main>
    );

  return (
    <main className="wrap">
      {method === "code" ? (
        <form className="card login" onSubmit={recoverWithCode}>
          <h1>Pulihkan kata sandi</h1>
          <p>Masukkan username dan kode pemulihan yang disimpan saat membuat akun.</p>
          <div className="field">
            <label htmlFor="username">Username</label>
            <input id="username" required autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="recovery-code">Kode pemulihan</label>
            <input id="recovery-code" required autoComplete="off" autoCapitalize="off" spellCheck={false} value={recoveryCode} onChange={(event) => setRecoveryCode(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="new-password">Kata sandi baru</label>
            <input id="new-password" type="password" required minLength={6} autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="confirm-password">Konfirmasi kata sandi baru</label>
            <input id="confirm-password" type="password" required minLength={6} autoComplete="new-password" value={confirm} onChange={(event) => setConfirm(event.target.value)} />
          </div>
          {msg && <p className="err" role="alert">{msg}</p>}
          <button className="btn" disabled={busy}>{busy ? "Memulihkan..." : "Atur kata sandi baru"}</button>
          <p className="alt"><button style={{ border: 0, background: "none", color: "var(--accent)", font: "inherit", fontWeight: 600, cursor: "pointer", padding: 0 }} type="button" onClick={() => { setMethod("email"); setMsg(""); }}>Akun lama dengan email? Reset lewat email</button></p>
          <p className="alt"><a href="/">Kembali ke halaman masuk</a></p>
        </form>
      ) : (
        <form className="card login" onSubmit={recoverWithEmail}>
          <h1>Lupa kata sandi</h1>
          <p>Akun yang dibuat tanpa email dapat dipulihkan menggunakan kode pemulihan.</p>
          <div className="field">
            <label htmlFor="email">Email pemulihan</label>
            <input id="email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} />
          </div>
          {msg && <p className="err" role="alert">{msg}</p>}
          <button className="btn" disabled={busy}>{busy ? "Mengirim..." : "Kirim tautan reset"}</button>
          <p className="alt"><button style={{ border: 0, background: "none", color: "var(--accent)", font: "inherit", fontWeight: 600, cursor: "pointer", padding: 0 }} type="button" onClick={() => { setMethod("code"); setMsg(""); }}>Pulihkan dengan kode</button></p>
          <p className="alt"><a href="/">Kembali ke halaman masuk</a></p>
        </form>
      )}
    </main>
  );
}
