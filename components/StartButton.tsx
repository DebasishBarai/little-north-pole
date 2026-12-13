"use client";
import type { MouseEvent, ReactNode } from "react";

// Jumps to the order form and puts the cursor in the first name field, so the
// keyboard is already open. Without JS it is a plain link to #write.
export default function StartButton({ className = "", children }: { className?: string; children: ReactNode }) {
  function go(e: MouseEvent<HTMLAnchorElement>) {
    const input = document.getElementById("kid-name") as HTMLInputElement | null;
    if (!input) return;
    e.preventDefault();
    history.replaceState(null, "", "#write");
    input.focus({ preventScroll: true });
    input.scrollIntoView({ behavior: "smooth", block: "center" });
  }
  return (
    <a href="#write" onClick={go} className={className}>
      {children}
    </a>
  );
}
