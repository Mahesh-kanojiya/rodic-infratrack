import crypto from "crypto";
import { cookies } from "next/headers";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/db";
import { ForbiddenError, UnauthorizedError } from "@/lib/errors";

export const SESSION_COOKIE_NAME = "rodic_infratrack_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  userId: string;
  role: UserRole;
  email: string;
  companyId: string | null;
  exp: number;
}

export interface AuthenticatedUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  companyId: string | null;
  companyName: string | null;
  isActive: boolean;
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SESSION_SECRET environment variable must be set (min 16 chars) in production.");
    }
    return "dev-fallback-rodic-infratrack-secret-key";
  }
  return secret;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
  const padded = input + "=".repeat((4 - (input.length % 4)) % 4);
  const base64 = padded.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(base64, "base64").toString("utf8");
}

export function signSessionToken(payload: Omit<SessionPayload, "exp">): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const body = base64UrlEncode(JSON.stringify(fullPayload));
  const data = `${header}.${body}`;
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(data)
    .digest();
  return `${data}.${base64UrlEncode(sig)}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const data = `${header}.${body}`;
    const expectedSig = base64UrlEncode(
      crypto.createHmac("sha256", getSessionSecret()).update(data).digest()
    );

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const parsed = JSON.parse(base64UrlDecode(body)) as SessionPayload;
    if (!parsed.userId || !parsed.exp || parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production" && process.env.ALLOW_INSECURE_COOKIE !== "true",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  };
}

export function createSessionTokenForUser(user: {
  id: string;
  role: UserRole;
  email: string;
  companyId: string | null;
}): string {
  return signSessionToken({
    userId: user.id,
    role: user.role,
    email: user.email,
    companyId: user.companyId,
  });
}

export async function setSessionCookie(user: {
  id: string;
  role: UserRole;
  email: string;
  companyId: string | null;
}): Promise<string> {
  const token = createSessionTokenForUser(user);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
  return token;
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(request?: Request): Promise<AuthenticatedUser | null> {
  let token: string | undefined;

  if (request) {
    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader) {
      const pairs = cookieHeader.split(";").map((p) => p.trim());
      for (const pair of pairs) {
        const idx = pair.indexOf("=");
        if (idx > -1 && pair.slice(0, idx) === SESSION_COOKIE_NAME) {
          token = decodeURIComponent(pair.slice(idx + 1));
          break;
        }
      }
    }
  }

  if (!token) {
    try {
      const cookieStore = await cookies();
      token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    } catch {
      return null;
    }
  }

  if (!token) return null;
  const payload = verifySessionToken(token);
  if (!payload) return null;

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    include: { company: { select: { name: true } } },
  });

  if (!user || !user.isActive) return null;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    companyId: user.companyId,
    companyName: user.company?.name ?? null,
    isActive: user.isActive,
  };
}

export async function requireAuth(request?: Request): Promise<AuthenticatedUser> {
  const user = await getCurrentUser(request);
  if (!user) {
    throw new UnauthorizedError("Authentication required. Please sign in.");
  }
  return user;
}

export function requireRole(user: AuthenticatedUser, allowedRoles: UserRole[]): void {
  if (!allowedRoles.includes(user.role)) {
    throw new ForbiddenError(
      `Access denied for role ${user.role}. Required role: ${allowedRoles.join(" or ")}.`
    );
  }
}

/**
 * Returns the list of package IDs accessible to the given user based on role and assignments.
 * Admins see all packages.
 */
export async function getAccessiblePackageIds(user: AuthenticatedUser): Promise<string[] | null> {
  if (user.role === UserRole.ADMIN) {
    return null; // null means unrestricted (all packages)
  }

  const assignments = await prisma.packageAssignment.findMany({
    where: {
      OR: [
        { userId: user.id },
        ...(user.companyId ? [{ companyId: user.companyId }] : []),
      ],
    },
    select: { packageId: true },
  });

  return Array.from(new Set(assignments.map((a) => a.packageId)));
}

/**
 * Enforces server-side package access for the current user.
 */
export async function assertPackageAccess(
  user: AuthenticatedUser,
  packageId: string
): Promise<void> {
  if (user.role === UserRole.ADMIN) return;

  const assignment = await prisma.packageAssignment.findFirst({
    where: {
      packageId,
      OR: [
        { userId: user.id },
        ...(user.companyId ? [{ companyId: user.companyId }] : []),
      ],
    },
    select: { id: true },
  });

  if (!assignment) {
    throw new ForbiddenError("You are not authorized to access this road package.");
  }
}
