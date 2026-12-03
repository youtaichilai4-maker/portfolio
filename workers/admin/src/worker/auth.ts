import { createRemoteJWKSet, jwtVerify } from "jose";

export type AuthEnv = {
    ADMIN_EMAIL?: string;
    ACCESS_TEAM_DOMAIN?: string;
    ACCESS_AUD?: string;
    DEV_AUTH_BYPASS?: string;
};

const jwksByIssuer = new Map<string, ReturnType<typeof createRemoteJWKSet>>();

/**
 * Returns the signed-in admin's email, or null.
 *
 * Cloudflare Access already blocks everyone but ADMIN_EMAIL at the edge; this is
 * the second lock, so a misconfigured or disabled Access policy fails closed.
 */
export async function authorize(req: Request, env: AuthEnv): Promise<string | null> {
    const host = new URL(req.url).hostname;
    if (env.DEV_AUTH_BYPASS === "true" && (host === "localhost" || host === "127.0.0.1")) {
        return env.ADMIN_EMAIL ?? "dev@localhost";
    }

    const token = req.headers.get("cf-access-jwt-assertion");
    const admin = env.ADMIN_EMAIL?.trim().toLowerCase();
    if (!token || !admin || !env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD) {
        // Reasons only — never the token or any address.
        console.warn("auth: denied", { token: !!token, adminEmail: !!admin, team: !!env.ACCESS_TEAM_DOMAIN, aud: !!env.ACCESS_AUD });
        return null;
    }

    const issuer = `https://${env.ACCESS_TEAM_DOMAIN.replace(/^https?:\/\//, "").replace(/\/$/, "")}`;
    let jwks = jwksByIssuer.get(issuer);
    if (!jwks) {
        jwks = createRemoteJWKSet(new URL(`${issuer}/cdn-cgi/access/certs`));
        jwksByIssuer.set(issuer, jwks);
    }
    try {
        const { payload } = await jwtVerify(token, jwks, { issuer, audience: env.ACCESS_AUD });
        const email = typeof payload.email === "string" ? payload.email.toLowerCase() : "";
        if (email !== admin) console.warn("auth: denied", { reason: "email mismatch", hasEmailClaim: !!email });
        return email === admin ? email : null;
    } catch (e) {
        console.warn("auth: denied", { reason: "jwt verify failed", error: String(e) });
        return null;
    }
}
