export const DIAL_BY_ISO: Record<string, string> = {
  NE: "227", BF: "226", BJ: "229", CI: "225", CM: "237", GN: "224", ML: "223",
  SN: "221", TG: "228", TD: "235", GA: "241", CG: "242", CD: "243", CF: "236",
  MA: "212", DZ: "213", FR: "33", US: "1", CA: "1",
};

export const PAY_COUNTRIES: { iso: string; name: string }[] = [
  { iso: "NE", name: "Niger" }, { iso: "BF", name: "Burkina Faso" }, { iso: "BJ", name: "Bénin" },
  { iso: "CI", name: "Côte d'Ivoire" }, { iso: "ML", name: "Mali" }, { iso: "SN", name: "Sénégal" },
  { iso: "TG", name: "Togo" }, { iso: "TD", name: "Tchad" }, { iso: "CM", name: "Cameroun" },
];

/** Numéro national sans indicatif ni 0 initial (format attendu par Chariow). */
export function normalizePhoneNumber(iso: string, raw: string): string {
  let digits = (raw || "").replace(/\D/g, "");
  const dial = DIAL_BY_ISO[(iso || "").toUpperCase()];
  if (dial) {
    if (digits.startsWith(`00${dial}`)) digits = digits.slice(2 + dial.length);
    else if (digits.startsWith(dial) && digits.length > dial.length + 5) digits = digits.slice(dial.length);
  } else if (digits.startsWith("00")) digits = digits.slice(2);
  return digits.replace(/^0+/, "");
}

export function isPlausiblePhone(national: string): boolean {
  return /^\d{6,15}$/.test(national);
}
