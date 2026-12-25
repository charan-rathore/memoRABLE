"use client";
import { useEffect } from "react";

export default function Callback() {
  useEffect(() => {
    const query = new URLSearchParams(location.search);
    history.replaceState(null, "", location.pathname);
    const state = query.get("state");
    if (!state || !/^[\w-]{43}$/.test(state)) return;
    const channel = new BroadcastChannel("studio-" + state);
    channel.postMessage(query.get("code"));
    channel.close();
    window.close();
  }, []);
  return <main style={{ padding: 40 }}>Return to the memoRABLE tab to check your draft.</main>;
}
