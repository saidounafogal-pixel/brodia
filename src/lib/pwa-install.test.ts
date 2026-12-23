import { describe, expect, it } from "vitest";
import { installPlatform } from "./pwa-install";
import { atelierUrl, campaignUrl, canonicalNavigation, estLienEnrolement, LEGACY_BRODIA_HOST } from "./site-url";

describe("plateformes d'installation PWA", () => {
  it("distingue les navigateurs natifs et intégrés", () => {
    expect(installPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari")).toBe("ios");
    expect(installPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari", 5)).toBe("ios");
    expect(installPlatform("Mozilla/5.0 (Linux; Android 14) Chrome/123.0")).toBe("android");
    expect(installPlatform("Mozilla/5.0 (Windows NT 10.0) Chrome/123.0")).toBe("desktop");
    expect(installPlatform("Mozilla/5.0 (iPhone) Instagram")).toBe("inapp");
    expect(installPlatform("Mozilla/5.0 (Linux; Android 14; wv)")).toBe("inapp");
  });
});
describe("domaine canonique", () => {
  it("génère les liens d'atelier et de campagne sans dépendre de l'hôte", () => {
    expect(atelierUrl("atelier-test")).toBe("https://brodiaapp.com/a/atelier-test");
    expect(atelierUrl("atelier-test", "test&123")).toBe("https://brodiaapp.com/a/atelier-test?invite=test%26123");
    expect(campaignUrl("niamey terrain")).toBe("https://brodiaapp.com/catalogue?utm_campaign=niamey+terrain");
  });
  it("redirige la navigation historique en préservant les paramètres", () => {
    expect(canonicalNavigation(new Request("https://"+LEGACY_BRODIA_HOST+"/a/atelier-test?invite=123", {headers:{accept:"text/html"}}))?.href).toBe("https://brodiaapp.com/a/atelier-test?invite=123");
  });
  it("n'interrompt ni les webhooks historiques, ni les assets, ni les POST", () => {
    for(const path of ["/api/public/chariow/webhook", "/sw.js", "/manifest.webmanifest", "/assets/index.js"]) {
      expect(canonicalNavigation(new Request("https://"+LEGACY_BRODIA_HOST+path,{headers:{accept:"text/html"}}))).toBeNull();
    }
    expect(canonicalNavigation(new Request("https://"+LEGACY_BRODIA_HOST+"/auth",{method:"POST",headers:{accept:"text/html"}}))).toBeNull();
    expect(canonicalNavigation(new Request("https://brodiaapp.com/",{headers:{accept:"text/html"}}))).toBeNull();
    expect(canonicalNavigation(new Request("https://brodia.site/a/x?invite=1",{headers:{accept:"text/html"}}))?.href).toBe("https://brodiaapp.com/a/x?invite=1");
  });
  it("reconnaît uniquement le QR d'enrôlement BrodIA", () => {
    expect(estLienEnrolement("https://brodiaapp.com/pro")).toBe(true);
    expect(estLienEnrolement("https://brodia.site/pro/")).toBe(true);
    expect(estLienEnrolement("https://brodiaapp.com/a/atelier-x")).toBe(false);
    expect(estLienEnrolement("https://faux-site.com/pro")).toBe(false);
    expect(estLienEnrolement("bonjour")).toBe(false);
  });
});
