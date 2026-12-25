const clientId = process.env.NEXT_PUBLIC_GMAIL_CLIENT_ID;
export const gmailConfigured = Boolean(clientId);
const scope = "https://www.googleapis.com/auth/gmail.compose";

function base64(bytes: Uint8Array) {
  let data = "";
  for (let i = 0; i < bytes.length; i += 8192) data += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(data);
}
const encode = (s: string) => base64(new TextEncoder().encode(s));
const urlSafe = (s: string) => s.replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const random = () => urlSafe(base64(crypto.getRandomValues(new Uint8Array(32))));

/** Fold the subject at Unicode code point boundaries, below RFC 2047's 75 characters. */
export function mime(title: string, html: string) {
  const words: string[] = [];
  let chunk = "";
  for (const char of title.replace(/[\r\n]+/g, " ")) {
    if (encode(chunk + char).length > 56) { words.push(chunk); chunk = ""; }
    chunk += char;
  }
  words.push(chunk);
  const subject = words.map((word) => "=?UTF-8?B?" + encode(word) + "?=").join("\r\n ");
  return [
    "Subject: " + subject, "MIME-Version: 1.0", 'Content-Type: text/html; charset="UTF-8"',
    "Content-Transfer-Encoding: base64", "", encode(html).match(/.{1,76}/g)?.join("\r\n") ?? "", "",
  ].join("\r\n");
}

export async function createDraft(token: string, title: string, html: string) {
  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/drafts", {
    method: "POST", redirect: "error", credentials: "omit", referrerPolicy: "no-referrer",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ message: { raw: urlSafe(encode(mime(title, html))) } }),
  });
  if (!response.ok || !(await response.json()).id) throw new Error("Gmail could not confirm the draft. Check Drafts before trying again.");
}

// Never load third-party scripts into the studio. A one-time random channel
// returns the OAuth code, without granting the sign-in tab an opener.
export async function authorizeAndDraft(title: string, html: string, signal: AbortSignal) {
  if (!clientId || !window.isSecureContext) throw new Error("Gmail is unavailable on this site. Use Copy email instead.");
  const state = random(), verifier = random();
  const challenge = urlSafe(base64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)))));
  const params = new URLSearchParams({
    client_id: clientId, redirect_uri: location.origin + "/gmail/callback", response_type: "code",
    scope, state, code_challenge: challenge, code_challenge_method: "S256", prompt: "select_account",
  });
  signal.throwIfAborted();
  const channel = new BroadcastChannel("studio-" + state);
  const code = await new Promise<string>((resolve, reject) => {
    const stop = () => { clearTimeout(timer); channel.close(); signal.removeEventListener("abort", cancel); };
    const cancel = () => { stop(); reject(new Error("Gmail connection cancelled.")); };
    const timer = setTimeout(() => { stop(); reject(new Error("Sign-in timed out. Allow pop-ups or copy the email instead.")); }, 120000);
    signal.addEventListener("abort", cancel);
    channel.onmessage = ({ data }) => {
      stop();
      if (typeof data === "string" && data) resolve(data);
      else reject(new Error("Gmail access was declined. Your draft remains here."));
    };
    window.open("https://accounts.google.com/o/oauth2/v2/auth?" + params, "_blank", "noopener,noreferrer");
  });
  const response = await fetch("/api/gmail/token", {
    method: "POST", headers: { "Content-Type": "application/json" }, signal,
    body: JSON.stringify({ code, verifier }), cache: "no-store", redirect: "error",
  });
  if (!response.ok) throw new Error("Gmail authorization failed. Copy the email or try again.");
  const { token } = await response.json();
  signal.throwIfAborted();
  await createDraft(token, title, html);
}
