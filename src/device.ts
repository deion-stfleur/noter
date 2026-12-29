/** True when this browser can record the screen. Phones and tablets usually cannot. */
export function canRecordScreen(): boolean {
  if (typeof navigator === "undefined") return false;
  if (!navigator.mediaDevices) return false;
  return typeof navigator.mediaDevices.getDisplayMedia === "function";
}

/** True on phones and tablets, including an iPad that asks for the desktop site. */
export function isPhoneOrTablet(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua)) return true;
  return (navigator.maxTouchPoints ?? 0) > 1 && /Macintosh/.test(ua);
}
