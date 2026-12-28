import { corsPreflight, jsonRes, parseCookies, randomId } from "../shared/http.js";
import { SESSION_COOKIE_NAME, extractSessionId, resolveUserSession } from "../shared/session.js";
import {
  GOOGLE_CLIENT_ID,
  getHostVaultConfig,
  isAdminEmail,
  saveHostVaultConfig
} from "../shared/host-drive.js";

const DRIVE_FULL_SCOPE = "https://www.googleapis.com/auth/drive";
// Regular users ONLY grant Calendar, Tasks, drive.appdata (strictly for their personal encrypted 2FA vault), and profile.
// QuickDrop, Second Brain, AI Chat & Tracker use the Admin's designated Host Drive folder automatically.
const CALENDAR_SCOPES = [
  "https://www.googleapis.com/auth/calendar.events",
  "https://www.googleapis.com/auth/tasks",
  "https://www.googleapis.com/auth/drive.appdata",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/userinfo.profile"
].join(" ");
const SIXTY_DAYS_SEC = 60 * 24 * 60 * 60;

function hasFullDriveAccess(scopeStr = "") {
  return String(scopeStr || "")
    .split(/\s+/)
    .includes(DRIVE_FULL_SCOPE);
}

function escapeHtml(str = "") {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildSessionCookie(sid, maxAgeSec, remember60, isProdDomain) {
  const expiresDate = new Date(Date.now() + maxAgeSec * 1000).toUTCString();
  return [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(sid)}`,
    "Path=/",
    ...(isProdDomain ? ["Domain=.dinhhuuphuc.com"] : []),
    "HttpOnly",
    "Secure",
    "SameSite=Lax",
    ...(remember60 ? [`Max-Age=${maxAgeSec}`, `Expires=${expiresDate}`] : [])
  ].join("; ");
}

async function fetchGoogleUserInfo(accessToken) {
  try {
    const res = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` }
    });
    if (!res.ok) return null;
    const u = await res.json();
    return {
      email: u.email || "",
      name: u.name || "",
      picture: u.picture || ""
    };
  } catch {
    return null;
  }
}

export async function handleAuthRoutes(pathname, request, env, url) {
  if (!pathname.startsWith("/api/auth/")) return null;
  if (request.method === "OPTIONS") return corsPreflight();

  const redirectUri = `${url.origin}/api/auth/google/callback`;
  const isProdDomain = url.hostname.endsWith("dinhhuuphuc.com");

  if (pathname === "/api/auth/google/start") {
    const remember60 = url.searchParams.get("remember60") !== "0";
    const extraDrive = url.searchParams.get("extra") === "drive";
    const hostVault = url.searchParams.get("host_vault") === "1";
    const forceConsent = url.searchParams.get("consent") === "1" || hostVault;
    const loginHint = (url.searchParams.get("login_hint") || "").trim().slice(0, 160);
    const returnTab = (url.searchParams.get("return_tab") || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 32);
    const returnToolCat = (url.searchParams.get("return_tool_cat") || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 32);

    const statePayload = btoa(
      JSON.stringify({
        nonce: randomId(12),
        remember60,
        extraDrive,
        hostVault,
        didForceConsent: forceConsent,
        returnTab,
        returnToolCat,
        ts: Date.now()
      })
    );

    const needFullDrive = extraDrive || hostVault;
    const requestedScopes = needFullDrive ? `${CALENDAR_SCOPES} ${DRIVE_FULL_SCOPE}` : CALENDAR_SCOPES;
    const authUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    authUrl.searchParams.set("client_id", GOOGLE_CLIENT_ID);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("response_type", "code");
    authUrl.searchParams.set("scope", requestedScopes);
    authUrl.searchParams.set("access_type", "offline");
    authUrl.searchParams.set("prompt", forceConsent ? "consent" : "select_account");
    if (loginHint) authUrl.searchParams.set("login_hint", loginHint);
    authUrl.searchParams.set("include_granted_scopes", "true");
    authUrl.searchParams.set("state", statePayload);

    return Response.redirect(authUrl.toString(), 302);
  }

  if (pathname === "/api/auth/google/callback") {
    const code = url.searchParams.get("code");
    const error = url.searchParams.get("error");
    const stateRaw = url.searchParams.get("state") || "";

    let remember60 = true;
    let extraDrive = false;
    let hostVault = false;
    let didForceConsent = false;
    let returnTab = "";
    let returnToolCat = "";
    try {
      const parsedState = JSON.parse(atob(stateRaw));
      remember60 = Boolean(parsedState?.remember60);
      extraDrive = Boolean(parsedState?.extraDrive);
      hostVault = Boolean(parsedState?.hostVault);
      didForceConsent = Boolean(parsedState?.didForceConsent);
      returnTab = String(parsedState?.returnTab || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 32);
      returnToolCat = String(parsedState?.returnToolCat || "").replace(/[^a-z0-9_-]/gi, "").slice(0, 32);
    } catch {}

    if (error || !code) {
      const errParams = new URLSearchParams({ gcal_error: error || "missing_code" });
      if (returnTab) errParams.set("tab", returnTab);
      if (returnToolCat) errParams.set("tool_cat", returnToolCat);
      return Response.redirect(`${url.origin}/?${errParams.toString()}`, 302);
    }

    if (!env.GOOGLE_CLIENT_SECRET) {
      return new Response("Hệ thống đăng nhập đang được bảo trì, vui lòng thử lại sau.", { status: 500 });
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code"
      })
    });

    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      return new Response(
        `<!doctype html><html lang="vi"><body style="font-family:sans-serif;padding:24px;">
          <h3>Lỗi đổi token Google (${tokenRes.status})</h3>
          <pre>${escapeHtml(JSON.stringify(tokenData, null, 2))}</pre>
          <p>redirect_uri đang gửi: <b>${escapeHtml(redirectUri)}</b></p>
          <a href="/">Quay lại trang chủ</a>
        </body></html>`,
        { status: 400, headers: { "Content-Type": "text/html; charset=UTF-8" } }
      );
    }

    const profile = (await fetchGoogleUserInfo(tokenData.access_token)) || {
      email: "",
      name: "",
      picture: ""
    };
    const emailKey = String(profile.email || "").toLowerCase().trim();

    let fallbackRefreshToken = null;
    const prevSid = extractSessionId(request);
    if (!tokenData.refresh_token && prevSid && env.AUTH_SESSIONS) {
      try {
        const prevRaw = await env.AUTH_SESSIONS.get(`sess:${prevSid}`);
        if (prevRaw) fallbackRefreshToken = JSON.parse(prevRaw)?.refreshToken || null;
      } catch {}
    }

    if (!tokenData.refresh_token && !fallbackRefreshToken && emailKey && env.AUTH_SESSIONS) {
      try {
        const savedRt = await env.AUTH_SESSIONS.get(`user_refresh_token:${emailKey}`);
        if (savedRt) fallbackRefreshToken = savedRt;
      } catch {}
    }

    const resolvedRefreshToken = tokenData.refresh_token || fallbackRefreshToken || null;

    if (remember60 && !resolvedRefreshToken && !didForceConsent) {
      const retryQs = new URLSearchParams({
        remember60: "1",
        consent: "1"
      });
      if (extraDrive) retryQs.set("extra", "drive");
      if (hostVault) retryQs.set("host_vault", "1");
      if (returnTab) retryQs.set("return_tab", returnTab);
      if (returnToolCat) retryQs.set("return_tool_cat", returnToolCat);
      if (profile.email) retryQs.set("login_hint", profile.email);
      return Response.redirect(`${url.origin}/api/auth/google/start?${retryQs.toString()}`, 302);
    }

    if (tokenData.refresh_token && emailKey && env.AUTH_SESSIONS) {
      try {
        await env.AUTH_SESSIONS.put(`user_refresh_token:${emailKey}`, tokenData.refresh_token);
      } catch {}
    }

    const grantedScopes = String(tokenData.scope || "");
    const hasDriveScope = hasFullDriveAccess(grantedScopes);
    const admin = isAdminEmail(emailKey);

    const maxAgeSec = remember60 ? SIXTY_DAYS_SEC : 24 * 60 * 60;
    const expiresAtMs = Date.now() + maxAgeSec * 1000;
    const expiresIn = Number(tokenData.expires_in) || 3600;
    const sessionId = randomId(24);

    // Save or refresh centralized Host Drive Vault credentials when Admin authorizes Drive access
    let hostVaultLinked = false;
    if (admin && hasDriveScope && resolvedRefreshToken) {
      const curVault = await getHostVaultConfig(env);
      if (hostVault || !curVault.configured) {
        await saveHostVaultConfig(
          {
            refreshToken: resolvedRefreshToken,
            accessToken: tokenData.access_token,
            accessExpiresAt: Date.now() + expiresIn * 1000,
            hostEmail: profile.email
          },
          env
        );
        hostVaultLinked = true;
      }
    }

    const vaultStatus = await getHostVaultConfig(env);

    const sessionRecord = {
      refreshToken: resolvedRefreshToken,
      accessToken: tokenData.access_token,
      accessExpiresAt: Date.now() + expiresIn * 1000,
      scope: grantedScopes,
      hasDriveScope,
      email: profile.email,
      name: profile.name,
      picture: profile.picture,
      remember60,
      expiresAtMs
    };

    if (env.AUTH_SESSIONS) {
      await env.AUTH_SESSIONS.put(`sess:${sessionId}`, JSON.stringify(sessionRecord), {
        expirationTtl: maxAgeSec
      });
    }

    const hashParams = new URLSearchParams({
      gcal_sid: sessionId,
      gcal_email: profile.email,
      gcal_name: profile.name,
      gcal_pic: profile.picture,
      gcal_exp: String(expiresAtMs),
      gcal_drive: hasDriveScope ? "1" : "0",
      gcal_admin: admin ? "1" : "0",
      gcal_host_ready: vaultStatus.configured ? "1" : "0"
    });

    const redirectQuery = new URLSearchParams({ gcal_ok: "1" });
    if (returnTab) redirectQuery.set("tab", returnTab);
    if (returnToolCat) redirectQuery.set("tool_cat", returnToolCat);
    if (extraDrive && hasDriveScope) redirectQuery.set("drive_ok", "1");
    if (hostVault && hostVaultLinked) redirectQuery.set("host_vault_ok", "1");

    return new Response(null, {
      status: 302,
      headers: {
        Location: `${url.origin}/?${redirectQuery.toString()}#${hashParams.toString()}`,
        "Cache-Control": "no-store",
        "Set-Cookie": buildSessionCookie(sessionId, maxAgeSec, remember60, isProdDomain)
      }
    });
  }

  if (pathname === "/api/auth/refresh") {
    const cookies = parseCookies(request.headers.get("Cookie") || "");
    const headerSid = (request.headers.get("X-Session-Id") || "").trim();
    const sid = cookies[SESSION_COOKIE_NAME] || headerSid;

    if (!sid || !env.AUTH_SESSIONS) {
      return jsonRes({ authenticated: false, reason: "no_cookie_or_kv" }, 200);
    }

    const rawSess = await env.AUTH_SESSIONS.get(`sess:${sid}`);
    if (!rawSess) {
      return jsonRes({ authenticated: false, reason: "session_not_found" }, 200);
    }

    const sess = JSON.parse(rawSess);
    if (sess.expiresAtMs && Date.now() > sess.expiresAtMs) {
      await env.AUTH_SESSIONS.delete(`sess:${sid}`);
      return jsonRes({ authenticated: false, reason: "session_expired" }, 200);
    }

    const remainingTtl = Math.max(60, Math.floor((sess.expiresAtMs - Date.now()) / 1000));
    const setCookieHeader =
      !cookies[SESSION_COOKIE_NAME] && headerSid
        ? { "Set-Cookie": buildSessionCookie(sid, remainingTtl, Boolean(sess.remember60), isProdDomain) }
        : {};

    let needSaveSession = false;

    if (!sess.accessToken || !sess.accessExpiresAt || Date.now() >= sess.accessExpiresAt - 60000) {
      if (!sess.refreshToken || !env.GOOGLE_CLIENT_SECRET) {
        return jsonRes({ authenticated: false, reason: "missing_refresh_token" }, 200);
      }

      const refreshRes = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: GOOGLE_CLIENT_ID,
          client_secret: env.GOOGLE_CLIENT_SECRET,
          refresh_token: sess.refreshToken,
          grant_type: "refresh_token"
        })
      });

      const refreshed = await refreshRes.json();
      if (!refreshRes.ok || !refreshed.access_token) {
        if (refreshed.error === "invalid_grant" && sess.email && env.AUTH_SESSIONS) {
          try {
            await env.AUTH_SESSIONS.delete(`user_refresh_token:${String(sess.email).toLowerCase().trim()}`);
          } catch {}
        }
        return jsonRes({ authenticated: false, reason: refreshed.error || "refresh_failed" }, 200);
      }

      const newExpiresIn = Number(refreshed.expires_in) || 3600;
      sess.accessToken = refreshed.access_token;
      sess.accessExpiresAt = Date.now() + newExpiresIn * 1000;
      if (refreshed.refresh_token) {
        sess.refreshToken = refreshed.refresh_token;
        if (sess.email && env.AUTH_SESSIONS) {
          try {
            await env.AUTH_SESSIONS.put(
              `user_refresh_token:${String(sess.email).toLowerCase().trim()}`,
              refreshed.refresh_token
            );
          } catch {}
        }
      }
      if (refreshed.scope) {
        sess.scope = refreshed.scope;
        sess.hasDriveScope = hasFullDriveAccess(refreshed.scope);
      }
      needSaveSession = true;
    }

    if ((!sess.name || !sess.picture) && sess.accessToken) {
      const info = await fetchGoogleUserInfo(sess.accessToken);
      if (info) {
        sess.email = info.email || sess.email;
        sess.name = info.name || sess.name;
        sess.picture = info.picture || sess.picture;
        needSaveSession = true;
      }
    }

    if (needSaveSession) {
      await env.AUTH_SESSIONS.put(`sess:${sid}`, JSON.stringify(sess), {
        expirationTtl: remainingTtl
      });
    }

    let extraProfile = { birthday: "", phone: "", gender: "", bio: "" };
    if (sess.email) {
      try {
        const pRaw = await env.AUTH_SESSIONS.get(`user_profile:${sess.email.toLowerCase()}`);
        if (pRaw) extraProfile = { ...extraProfile, ...JSON.parse(pRaw) };
      } catch {}
    }

    const hasDriveScope = Boolean(sess.hasDriveScope || hasFullDriveAccess(sess.scope));
    const admin = isAdminEmail(sess.email);
    const vaultStatus = await getHostVaultConfig(env);

    return jsonRes(
      {
        authenticated: true,
        accessToken: sess.accessToken,
        expiresIn: Math.max(60, Math.floor((sess.accessExpiresAt - Date.now()) / 1000)),
        email: sess.email || "",
        name: sess.name || "",
        picture: sess.picture || "",
        remember60: Boolean(sess.remember60),
        expiresAtMs: sess.expiresAtMs,
        hasDriveScope,
        isAdmin: admin,
        hostVaultReady: Boolean(vaultStatus.configured),
        profile: extraProfile
      },
      200,
      setCookieHeader
    );
  }

  if (pathname === "/api/auth/profile" && request.method === "POST") {
    const { email } = await resolveUserSession(request, env);
    if (!email) {
      return jsonRes({ error: "Vui lòng đăng nhập Google để lưu hồ sơ." }, 401);
    }

    try {
      const body = await request.json();
      const profileData = {
        birthday: String(body.birthday || "").slice(0, 32),
        phone: String(body.phone || "").slice(0, 32),
        gender: String(body.gender || "").slice(0, 32),
        bio: String(body.bio || "").slice(0, 300),
        updatedAt: new Date().toISOString()
      };
      await env.AUTH_SESSIONS.put(`user_profile:${email}`, JSON.stringify(profileData));
      return jsonRes({ ok: true, profile: profileData });
    } catch {
      return jsonRes({ error: "Không thể lưu thông tin tài khoản." }, 500);
    }
  }

  if (pathname === "/api/auth/logout") {
    const sid = extractSessionId(request);
    if (sid && env.AUTH_SESSIONS) {
      await env.AUTH_SESSIONS.delete(`sess:${sid}`);
    }
    const clearCookie = [
      `${SESSION_COOKIE_NAME}=`,
      "Path=/",
      ...(isProdDomain ? ["Domain=.dinhhuuphuc.com"] : []),
      "HttpOnly",
      "Secure",
      "SameSite=Lax",
      "Max-Age=0",
      "Expires=Thu, 01 Jan 1970 00:00:00 GMT"
    ].join("; ");
    return jsonRes({ ok: true }, 200, { "Set-Cookie": clearCookie });
  }

  return null;
}
