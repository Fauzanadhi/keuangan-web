import { randomBytes, createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const password = body && typeof body === "object" && "password" in body ? body.password : undefined;
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (typeof password !== "string" || !password || !token) {
    return NextResponse.json({ error: "Masukkan kata sandi saat ini dan masuk kembali." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anon || !service) {
    return NextResponse.json({ error: "Server belum dikonfigurasi." }, { status: 500 });
  }

  const client = createClient(url, anon, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: authData, error: authError } = await client.auth.getUser(token);
  if (authError || !authData.user) return NextResponse.json({ error: "Sesi masuk tidak valid. Masuk kembali." }, { status: 401 });

  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: profile, error: profileError } = await admin.from("profiles")
    .select("email")
    .eq("user_id", authData.user.id)
    .maybeSingle();
  if (profileError || !profile) {
    return NextResponse.json({ error: "Profil akun tidak ditemukan." }, { status: 500 });
  }

  const { error: passwordError } = await client.auth.signInWithPassword({
    email: profile.email,
    password,
  });
  if (passwordError) return NextResponse.json({ error: "Kata sandi saat ini tidak benar." }, { status: 401 });

  const recoveryCode = randomBytes(32).toString("base64url");
  const { data: saved, error: saveError } = await admin.from("password_recovery_codes").upsert({
    user_id: authData.user.id,
    code_hash: createHash("sha256").update(recoveryCode).digest("hex"),
    created_at: new Date().toISOString(),
    used_at: null,
  }, { onConflict: "user_id" }).select("user_id").maybeSingle();
  if (saveError || !saved) {
    return NextResponse.json({ error: "Kode pemulihan gagal disimpan. Pastikan migrasi kode pemulihan sudah dijalankan." }, { status: 500 });
  }

  return NextResponse.json({ recovery_code: recoveryCode });
}
