import { useEffect, useRef, type ReactNode } from "react";

const paths = {
  lock: "M6 10h12v10H6z M8 10V7a4 4 0 0 1 8 0v3 M12 14v2",
  upload: "M4 15v5h16v-5 M12 16V3 M6 9l6-6 6 6",
  download: "M4 15v5h16v-5 M12 3v12 M7 10l5 5 5-5",
  postcard: "M2 5h20v14H2z M2 16l6-6 5 5 3-3 6 5 M17 9h.4",
  email: "M2 5h20v14H2z M2 6l10 7L22 6",
  sheet: "M3 3h18v18H3z M3 9h18 M3 15h18 M10 9v12",
  templates: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  file: "M5 2h10l4 4v16H5z M14 2v5h5 M9 12h6 M9 16h6",
  close: "M5 5l14 14 M5 19L19 5",
  left: "M15 5l-7 7 7 7", right: "M9 5l7 7-7 7",
  edit: "M4 16L16 4l4 4L8 20H4z M13 7l4 4",
  check: "M5 12l5 5 9-10",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={paths[name]} /></svg>;
}

export function Dialog({ title, children, close }: { title: string; children: ReactNode; close: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return <dialog ref={ref} onCancel={close} aria-labelledby="panel-heading" onClick={(e) => { if (e.target === ref.current) close(); }}>
    <section>
      <header><h2 id="panel-heading">{title}</h2><button onClick={close} aria-label="Close"><Icon name="close" /></button></header>
      {children}
    </section>
  </dialog>;
}
