import { handleAuthRoutes } from "./auth/auth.js";
import { handleAdminHostDriveRoutes } from "./shared/host-drive.js";
import { handleChatRoutes } from "./ai/chat.js";
import { handleChatHistoryRoutes } from "./history/chat-history.js";
import { handleSecondBrainRoutes } from "./brain/routes.js";
import { handleTrackerRoutes } from "./tracker/routes.js";
import { handleQuickDropRoutes } from "./quickdrop/routes.js";
import { handleDispatchRoutes } from "./dispatch/routes.js";
import { handleWorkNewsRoutes } from "./work/gaoongdu-news.js";
import { handleNotepadRoutes } from "./notepad/notepad.js";
import { handleTranslateRoutes } from "./translate/translate.js";
import { handleStaticPages } from "./pages/pages.js";

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, "") || "/";

    const handlers = [
      () => handleAuthRoutes(pathname, request, env, url),
      () => handleAdminHostDriveRoutes(pathname, request, env),
      () => handleSecondBrainRoutes(pathname, request, env, ctx),
      () => handleTrackerRoutes(pathname, request, env, ctx),
      () => handleQuickDropRoutes(pathname, request, env, url, ctx),
      () => handleDispatchRoutes(pathname, request, env, ctx),
      () => handleWorkNewsRoutes(pathname, request, env),
      () => handleChatHistoryRoutes(pathname, request, env, url, ctx),
      () => handleChatRoutes(pathname, request, env, ctx),
      () => handleNotepadRoutes(pathname, request, env),
      () => handleTranslateRoutes(pathname, request, env)
    ];

    for (const run of handlers) {
      const res = await run();
      if (res) return res;
    }

    if (pathname === "/notepad" || pathname.startsWith("/notepad/")) {
      const htmlRes = await env.ASSETS.fetch(new Request(new URL("/index.html", request.url)));
      return new Response(htmlRes.body, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-cache"
        }
      });
    }

    const pageResponse = handleStaticPages(pathname);
    if (pageResponse) return pageResponse;

    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status !== 404) return assetResponse;
    return env.ASSETS.fetch(new Request(new URL("/index.html", request.url), request));
  }
};
