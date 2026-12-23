"use client";
import { useEffect, useState } from "react";

// Whole days until December 25, by the visitor's own calendar. 0 on the day itself.
function daysLeft(now = new Date()) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  let xmas = Date.UTC(now.getFullYear(), 11, 25);
  if (today > xmas) xmas = Date.UTC(now.getFullYear() + 1, 11, 25);
  return Math.round((xmas - today) / 86400000);
}

function useDaysLeft() {
  const [d, setD] = useState<number | null>(null);
  useEffect(() => setD(daysLeft()), []);
  return d;
}

export default function Countdown({ className = "" }: { className?: string }) {
  const d = useDaysLeft();
  const small = "font-mono text-[8.5px] font-bold leading-[1.2] tracking-[0.1em]";
  return (
    <div className={`relative grid h-[96px] w-[96px] shrink-0 place-items-center rounded-full border-2 border-current text-center ${className}`}>
      <div className="absolute inset-[5px] rounded-full border border-current opacity-70" />
      <div>
        <div className={small}>CHRISTMAS</div>
        <div className={small}>IS{d === 0 ? "" : " IN"}</div>
        <div className={`font-display leading-[1.1] ${d === 0 ? "text-[17px]" : "text-[26px]"}`}>{d === 0 ? "today!" : (d ?? "--")}</div>
        {d !== 0 && <div className={small}>{d === 1 ? "DAY" : "DAYS"}</div>}
      </div>
    </div>
  );
}

// The line beside the badge. "In time for Christmas" only while that is still true and still ahead.
export function DeliveryLine() {
  const d = useDaysLeft();
  return <p>Nothing to ship. {d === null || (d > 0 && d <= 60) ? "Download it tonight, in time for Christmas." : "Download it right away."}</p>;
}
