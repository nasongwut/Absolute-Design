import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { SESSION_COOKIE, hashToken, sessionCookieOptions } from "@/lib/admin-auth";
import { audit } from "@/lib/audit";

export async function POST(req: Request) {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (token) {
    const session = await prisma.adminSession.findUnique({
      where: { tokenHash: hashToken(token) },
      select: { id: true, user: { select: { id: true, email: true } } },
    });
    if (session) {
      await prisma.adminSession.deleteMany({ where: { id: session.id } });
      await audit("logout", { actor: session.user, target: session.user.email });
    }
  }
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, "", sessionCookieOptions(req));
  return res;
}
