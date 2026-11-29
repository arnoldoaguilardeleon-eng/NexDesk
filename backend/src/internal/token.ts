import { SignJWT, jwtVerify } from "jose";
import { z } from "zod";
import { env } from "../config/env.js";

/** Token interno entre el backend y el servidor MCP. Solo lleva identidad, nunca el rol. */
const key = new TextEncoder().encode(env.MCP_INTERNAL_JWT_SECRET);
export const INTERNAL_AUDIENCE = "mcp-server";
const ISSUER = "nexdesk-backend";
const TTL = "60s";

const claimsSchema = z.object({
  sub: z.string().uuid(),
  org_id: z.string().uuid(),
});

export interface InternalIdentity {
  userId: string;
  organizationId: string;
}

export async function signInternalToken(identity: InternalIdentity): Promise<string> {
  return new SignJWT({ org_id: identity.organizationId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(identity.userId)
    .setIssuer(ISSUER)
    .setAudience(INTERNAL_AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(TTL)
    .sign(key);
}

/** Verifica firma, algoritmo, emisor, audiencia y expiración. Lanza error si algo falla. */
export async function verifyInternalToken(token: string): Promise<InternalIdentity> {
  const { payload } = await jwtVerify(token, key, {
    algorithms: ["HS256"],
    issuer: ISSUER,
    audience: INTERNAL_AUDIENCE,
    requiredClaims: ["exp", "iat", "sub"],
    maxTokenAge: "90s",
  });
  const claims = claimsSchema.parse(payload);
  return { userId: claims.sub, organizationId: claims.org_id };
}
