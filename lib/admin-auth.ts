
import { SignJWT, jwtVerify } from 'jose';

export const ADMIN_SESSION_COOKIE = 'pece_admin_session';

const ISSUER = 'pece-sign-seal';
const AUDIENCE = 'pece-admin';

function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      'AUTH_SECRET must contain at least 32 characters.'
    );
  }

  return new TextEncoder().encode(secret);
}

export async function createAdminToken(user: {
  id: string;
  email: string;
}): Promise<string> {
  return new SignJWT({
    email: user.email,
    role: 'admin',
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(user.id)
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime('8h')
    .sign(getAuthSecret());
}

export async function verifyAdminToken(token: string) {
  try {
    const { payload } = await jwtVerify(
      token,
      getAuthSecret(),
      {
        algorithms: ['HS256'],
        issuer: ISSUER,
        audience: AUDIENCE,
      }
    );

    if (
      !payload.sub ||
      payload.role !== 'admin' ||
      typeof payload.email !== 'string'
    ) {
      return null;
    }

    return {
      id: payload.sub,
      email: payload.email,
      role: 'admin' as const,
    };
  } catch {
    return null;
  }
}
