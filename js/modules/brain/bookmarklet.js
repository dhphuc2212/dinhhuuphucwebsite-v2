window.SecondBrainBookmarklet = (function () {
  const CAPTURE_STORAGE_KEY = "dhp_brain_pending_capture_v1";

  function getTargetOrigin() {
    if (window.location?.origin && /^https?:\/\//i.test(window.location.origin)) {
      return window.location.origin;
    }
    return "https://dinhhuuphuc.com";
  }

  // CSP-safe Bookmarklet for Facebook, TikTok, YouTube & any webpage.
  // Extracts visible post/caption/selection directly in the user's logged-in browser tab
  // and passes it to dinhhuuphuc.com/?tab=brain#capture=<base64url> via window.open (no cross-origin fetch blocked by CSP).
  function buildBookmarkletCode(origin = getTargetOrigin()) {
    const cleanOrigin = String(origin || "https://dinhhuuphuc.com").replace(/\/+$/, "");
    const fn = `(function(){try{var u=location.href,h=location.hostname.toLowerCase(),t=document.title||"",p=/facebook\\.com|fb\\.watch/.test(h)?"facebook":/tiktok\\.com/.test(h)?"tiktok":/youtube\\.com|youtu\\.be/.test(h)?"youtube":"article",sel=(window.getSelection?String(window.getSelection()):"").trim(),parts=[];if(sel&&sel.length>12)parts.push(sel);if(p==="facebook"){var fbSels=['[data-ad-preview="message"]','[data-ad-comet-preview="message"]','[role="article"] [dir="auto"]','[role="main"] [dir="auto"]'];var seen=new Set();for(var i=0;i<fbSels.length&&parts.join("\\n").length<2800;i++){document.querySelectorAll(fbSels[i]).forEach(function(el){var tx=(el.innerText||"").trim();if(tx.length>18&&!seen.has(tx)&&parts.join("\\n").length<2800){seen.add(tx);parts.push(tx);}});}}else if(p==="tiktok"){var tkSels=['[data-e2e="browse-video-desc"]','[data-e2e="video-desc"]','h1[data-e2e="browse-video-desc"]','[data-e2e="browse-username"]','[data-e2e="video-author-uniqueid"]'];tkSels.forEach(function(s){document.querySelectorAll(s).forEach(function(el){var tx=(el.innerText||"").trim();if(tx&&parts.indexOf(tx)===-1)parts.push(tx);});});}else if(p==="article"){var art=document.querySelector("article,main");if(art&&art.innerText)parts.push(art.innerText.trim().slice(0,2600));}var md=document.querySelector('meta[property="og:description"],meta[name="description"]');if(md&&md.content&&parts.join("\\n").length<200)parts.push(md.content.trim());var c=parts.join("\\n\\n").replace(/\\s{3,}/g,"\\n").trim().slice(0,2800);var payload=JSON.stringify({u:u,t:t.slice(0,180),p:p,c:c});var b64=btoa(unescape(encodeURIComponent(payload))).replace(/\\+/g,"-").replace(/\\//g,"_").replace(/=+$/,"");var dest="${cleanOrigin}/?tab=brain#capture="+b64;var w=window.open(dest,"_blank");if(!w)location.href=dest;}catch(e){alert("Không thể gửi sang Second Brain: "+e.message);}})();`;
    return "javascript:" + fn;
  }

  function decodeBase64UrlUtf8(b64url = "") {
    const padLen = (4 - (b64url.length % 4)) % 4;
    const b64 = b64url.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat(padLen);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder("utf-8").decode(bytes);
  }

  function stashCaptureFromHash() {
    const hash = String(window.location.hash || "");
    if (!hash.startsWith("#capture=")) return null;
    const raw = hash.slice("#capture=".length).trim();
    if (!raw) return null;
    try {
      const jsonStr = decodeBase64UrlUtf8(raw);
      const obj = JSON.parse(jsonStr);
      if (obj && (obj.u || obj.c || obj.t)) {
        const normalized = {
          sourceUrl: String(obj.u || "").trim(),
          title: String(obj.t || "").trim(),
          category: String(obj.p || "").trim() || "article",
          capturedText: String(obj.c || "").trim()
        };
        try {
          sessionStorage.setItem(CAPTURE_STORAGE_KEY, JSON.stringify(normalized));
        } catch {}
        history.replaceState(null, "", "/?tab=brain#brain");
        return normalized;
      }
    } catch {}
    return null;
  }

  function peekPendingCapture() {
    stashCaptureFromHash();
    try {
      const raw = sessionStorage.getItem(CAPTURE_STORAGE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearPendingCapture() {
    try {
      sessionStorage.removeItem(CAPTURE_STORAGE_KEY);
    } catch {}
  }

  function bindBookmarkletUI(notifyFn) {
    const code = buildBookmarkletCode();
    const dragLink = document.getElementById("sbBookmarkletDragLink");
    const copyBtn = document.getElementById("sbBookmarkletCopyBtn");
    const codePreview = document.getElementById("sbBookmarkletCodePreview");

    if (dragLink) {
      dragLink.setAttribute("href", code);
      dragLink.onclick = (e) => {
        e.preventDefault();
        notifyFn?.("Hãy kéo nút này thả lên thanh Dấu trang (Bookmarks Bar) của trình duyệt nhé!", "info");
      };
    }

    if (codePreview) {
      codePreview.value = code;
    }

    if (copyBtn) {
      copyBtn.onclick = async () => {
        try {
          await navigator.clipboard.writeText(code);
          notifyFn?.("✅ Đã sao chép mã nút lưu nhanh! Tạo 1 dấu trang mới trên trình duyệt rồi dán vào ô URL.", "success");
        } catch {
          if (codePreview) {
            codePreview.select();
            document.execCommand?.("copy");
          }
          notifyFn?.("Đã chọn mã nút lưu nhanh — hãy bấm Ctrl+C để sao chép.", "info");
        }
      };
    }
  }

  return {
    buildBookmarkletCode,
    stashCaptureFromHash,
    peekPendingCapture,
    clearPendingCapture,
    bindBookmarkletUI
  };
})();
