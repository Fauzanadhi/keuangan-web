import { createHash, randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const usernameInput = body && typeof body === "object" && "username" in body ? body.username : undefined;
  const password = body && typeof body === "object" && "password" in body ? body.password : undefined;
  if (typeof usernameInput !== "string" || typeof password !== "string") {
    return NextResponse.json({ error: "Username dan kata sandi wajib diisi." }, { status: 400 });
  }

  const username = usernameInput.trim().replace(/\s+/g, " ");
  if (username.length < 3 || username.length > 20 || !/^[A-Za-z0-9_]+( [A-Za-z0-9_]+)*$/.test(username)) {
    return NextResponse.json({ error: "Username 3-20 karakter: huruf, angka, spasi, atau garis bawah (_)." }, { status: 400 });
  }
  if (password.length < 6) {
    return NextResponse.json({ error: "Kata sandi minimal 6 karakter." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) {
    return NextResponse.json({ error: "Server belum dikonfigurasi (SUPABASE_SERVICE_ROLE_KEY)." }, { status: 500 });
  }

  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: existing, error: lookupError } = await admin
    .from("profiles")
    .select("user_id")
    .eq("username_lower", username.toLowerCase())
    .maybeSingle();
  if (lookupError) return NextResponse.json({ error: "Profil tidak dapat diperiksa. Pastikan migrasi akun username sudah dijalankan." }, { status: 500 });
  if (existing) return NextResponse.json({ error: "Username sudah dipakai, coba yang lain." }, { status: 409 });

  const internalEmail = `${randomUUID()}@akun.example.com`;
  const client = createClient(url, anon, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: signedUp, error: signUpError } = await client.auth.signUp({
    email: internalEmail,
    password,
    options: { data: { username } },
  });
  if (signUpError || !signedUp.user) {
    const { data: duplicate, error: duplicateLookupError } = await admin
      .from("profiles")
      .select("user_id")
      .eq("username_lower", username.toLowerCase())
      .maybeSingle();
    if (duplicateLookupError) return NextResponse.json({ error: "Pendaftaran gagal. Periksa konfigurasi database Supabase." }, { status: 500 });
    if (duplicate) return NextResponse.json({ error: "Username sudah dipakai, coba yang lain." }, { status: 409 });
    return NextResponse.json({ error: `Pendaftaran gagal: ${signUpError?.message ?? "server tidak membuat akun."}` }, { status: 400 });
  }

  if (!signedUp.session) {
    const { error: deleteError } = await admin.auth.admin.deleteUser(signedUp.user.id);
    if (deleteError) {
      return NextResponse.json({ error: "Konfirmasi email Supabase masih aktif. Matikan konfirmasi email lalu minta pengelola menghapus pendaftaran yang tertunda ini." }, { status: 500 });
    }
    return NextResponse.json({ error: "Konfirmasi email Supabase masih aktif. Matikan konfirmasi email untuk mendaftar tanpa email." }, { status: 400 });
  }

  const recoveryCode = randomBytes(32).toString("base64url");
  const { error: recoveryError } = await admin.from("password_recovery_codes").insert({
    user_id: signedUp.user.id,
    code_hash: createHash("sha256").update(recoveryCode).digest("hex"),
  });
  if (recoveryError) {
    const { error: deleteError } = await admin.auth.admin.deleteUser(signedUp.user.id);
    if (deleteError) {
      return NextResponse.json({ error: "Pendaftaran gagal menyimpan kode pemulihan. Hubungi pengelola sebelum mencoba lagi." }, { status: 500 });
    }
    return NextResponse.json({ error: "Jalankan migrasi_kode_pemulihan.sql di Supabase, lalu coba daftar kembali." }, { status: 500 });
  }

  return NextResponse.json({
    access_token: signedUp.session.access_token,
    refresh_token: signedUp.session.refresh_token,
    recovery_code: recoveryCode,
  });
}
