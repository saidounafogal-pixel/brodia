export type InstallPlatform = "ios" | "android" | "desktop" | "inapp";
export type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
export function installPlatform(ua: string, maxTouchPoints = 0): InstallPlatform {
  if (/FBAN|FBAV|Instagram|WhatsApp|Line\/|TikTok|Snapchat|; wv\)/i.test(ua)) return "inapp";
  if (/iphone|ipad|ipod/i.test(ua) || (/Mac/i.test(ua) && maxTouchPoints > 1)) return "ios";
  if (/android/i.test(ua)) return "android";
  return "desktop";
}
export function standalone() {
  return window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}
export function currentManifest() {
  return document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.getAttribute("href") ?? "";
}
