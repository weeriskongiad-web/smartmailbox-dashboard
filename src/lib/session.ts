// ═══════════════════════════════════════════════════════════════════════
//  Session — คุกกี้ล็อกอินแบบเซ็นด้วย HMAC (ใช้ได้ทั้ง Edge middleware และ Node)
//  รูปแบบคุกกี้:  <expiresAtMs>.<hmac-hex>
// ═══════════════════════════════════════════════════════════════════════

export const SESSION_COOKIE = "smb_session";
export const SESSION_MAX_AGE_SEC = 60 * 60 * 24 * 7; // 7 วัน

const encoder = new TextEncoder();

function getSecret(): string | null {
  // SESSION_SECRET แนะนำให้ตั้งแยก ถ้าไม่ตั้งจะใช้รหัสผ่าน dashboard แทน
  const secret = process.env.SESSION_SECRET || process.env.DASHBOARD_PASSWORD;
  return secret && secret.length > 0 ? secret : null;
}

async function hmacHex(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** เทียบ string แบบใช้เวลาคงที่ (กัน timing attack) */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSessionToken(): Promise<string | null> {
  const secret = getSecret();
  if (!secret) return null;
  const exp = String(Date.now() + SESSION_MAX_AGE_SEC * 1000);
  return `${exp}.${await hmacHex(exp, secret)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const secret = getSecret();
  if (!secret || !token) return false;
  const [exp, sig] = token.split(".");
  if (!exp || !sig || !/^\d+$/.test(exp)) return false;
  if (Number(exp) < Date.now()) return false;
  return safeEqual(sig, await hmacHex(exp, secret));
}

export function isPasswordConfigured(): boolean {
  return !!process.env.DASHBOARD_PASSWORD;
}
