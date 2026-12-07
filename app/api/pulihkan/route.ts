import { createHash, randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function hashCode(code: string) {
  return createHash("sha256").update(code).digest("hex");
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const usernameInput = body && typeof body === "object" && "username" in body ? body.username : undefined;
  const recoveryCode = body && typeof body === "object" && "recoveryCode" in body ? body.recoveryCode : undefined;
  const password = body && typeof body === "object" && "password" in body ? body.password : undefined;
  if (typeof usernameInput !== "string" || typeof recoveryCode !== "string" || typeof password !== "string") {
    return NextResponse.json({ error: "Username, kode pemulihan, dan kata sandi baru wajib diisi." }, { status: 400 });
  }

  const username = usernameInput.trim().replace(/\s+/g, " ").toLowerCase();
  if (username.length < 3 || username.length > 20 || !/^[a-z0-9_]+( [a-z0-9_]+)*$/.test(username)) {
    return NextResponse.json({ error: "Username tidak valid." }, { status: 400 });
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(recoveryCode)) {
    return NextResponse.json({ error: "Username, kode pemulihan, atau kata sandi salah." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Kata sandi minimal 6 karakter." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !service) {
    return NextResponse.json({ error: "Server belum dikonfigurasi." }, { status: 500 });
  }

  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
  const oldCodeHash = hashCode(recoveryCode);
  const { data: userId, error: consumeError } = await admin.rpc("consume_password_recovery_code", {
    p_username: username,
    p_code_hash: oldCodeHash,
  });
  if (consumeError) {
    return NextResponse.json({ error: "Pemulihan belum siap. Jalankan migrasi_kode_pemulihan.sql di Supabase." }, { status: 500 });
  }
  if (!userId) {
    return NextResponse.json({ error: "Username, kode pemulihan, atau kata sandi salah." }, { status: 400 });
  }

  const { error: passwordError } = await admin.auth.admin.updateUserById(userId, { password });
  if (passwordError) {
    const { data: restored, error: restoreError } = await admin.from("password_recovery_codes")
      .update({ used_at: null })
      .eq("user_id", userId)
      .eq("code_hash", oldCodeHash)
      .select("user_id")
      .maybeSingle();
    if (restoreError || !restored) {
      return NextResponse.json({ error: "Password belum berubah, tetapi kode tidak dapat dipulihkan. Hubungi pengelola." }, { status: 500 });
    }
    return NextResponse.json({ error: "Password belum dapat diubah. Periksa konfigurasi Supabase dan coba lagi." }, { status: 500 });
  }

  const newRecoveryCode = randomBytes(32).toString("base64url");
  const { data: rotated, error: rotateError } = await admin.from("password_recovery_codes")
    .update({ code_hash: hashCode(newRecoveryCode), created_at: new Date().toISOString(), used_at: null })
    .eq("user_id", userId)
    .select("user_id")
    .maybeSingle();
  if (rotateError || !rotated) {
    const { data: restored, error: restoreError } = await admin.from("password_recovery_codes")
      .update({ used_at: null })
      .eq("user_id", userId)
      .eq("code_hash", oldCodeHash)
      .select("user_id")
      .maybeSingle();
    if (restoreError || !restored) {
      return NextResponse.json({ error: "Password berhasil diubah, tetapi kode pemulihan baru gagal dibuat. Hubungi pengelola." }, { status: 500 });
    }
    return NextResponse.json({
      ok: true,
      recovery_code: recoveryCode,
      warning: "Simpan kembali kode pemulihan lama; kode baru tidak berhasil dibuat.",
    });
  }

  return NextResponse.json({ ok: true, recovery_code: newRecoveryCode });
}
