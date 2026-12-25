import { useEffect, useRef, useState } from "react";
import { authorizeAndDraft, gmailConfigured, mime } from "./gmail";
import { download } from "./publish";
import { Dialog } from "./ui";

export function MailPanel({ title, html, plain, close }: { title: string; html: string; plain: string; close: () => void }) {
  const [status, setStatus] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  async function copy() {
    try {
      await navigator.clipboard.write([new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([plain], { type: "text/plain" }),
      })]);
      setStatus("Formatted email copied. Open Gmail and paste into the message body.");
    } catch { setStatus("Clipboard unavailable. Download the HTML or email file instead."); }
  }
  async function draft() {
    if (active.current) return;
    const operation = new AbortController();
    active.current = operation;
    setPending(true);
    setStatus("Sign in to Google in the new tab. Allow pop-ups if it does not appear.");
    try {
      await authorizeAndDraft(title, html, operation.signal);
      setDone(true);
      setStatus("Draft created in Gmail. No message was sent.");
    } catch (error) {
      setStatus(error instanceof Error && error.name === "Error" ? error.message : "Could not confirm a draft. Check Gmail before retrying.");
    } finally { active.current = null; setPending(false); }
  }
  return <Dialog title="Take this email to Gmail" close={close}>
    <p>The draft includes the subject and formatted message below. Your file is never attached. Review the text before sharing it with Google.</p>
    <div className="st-review"><b>{title}</b><div dangerouslySetInnerHTML={{ __html: html }} /></div>
    {gmailConfigured ? <>
      <p>Google’s compose permission allows managing drafts and sending mail. This app only creates an unaddressed draft.</p>
      <button className="st-primary" disabled={pending || done} onClick={draft}>Connect &amp; create Gmail draft</button>
      {pending && <button className="st-btn" onClick={() => active.current?.abort()}>Cancel sign-in</button>}
    </> : <p>Direct drafts need Google OAuth setup on this site. Copy the formatted message, open Gmail and paste it into a new draft.</p>}
    <div className="st-row">
      <button className="st-btn" onClick={copy}>Copy email</button>
      <button className="st-btn" disabled={typeof navigator !== "undefined" && !navigator.clipboard} onClick={() => navigator.clipboard.writeText(title).then(() => setStatus("Subject copied."), () => setStatus("Select and copy the subject above."))}>Copy subject</button>
      <a className="st-btn" href="https://mail.google.com/mail/u/0/#inbox?compose=new" rel="noopener noreferrer" target="_blank">Open Gmail ↗</a>
      <button className="st-btn" onClick={() => download(new Blob([mime(title, html)], { type: "message/rfc822" }), "brief.eml")}>Save .eml</button>
    </div>
    <p role="status">{status}</p>
  </Dialog>;
}
