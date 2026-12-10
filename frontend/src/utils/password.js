/* Password rules for GrosGo accounts */
export const PW_RULES = [
  { id: "len",   label: "At least 8 characters",                 short: "8 or more characters", test: (p) => p.length >= 8 },
  { id: "upper", label: "One capital letter (A–Z)",              short: "a capital letter",     test: (p) => /[A-Z]/.test(p) },
  { id: "lower", label: "One small letter (a–z)",                short: "a small letter",       test: (p) => /[a-z]/.test(p) },
  { id: "num",   label: "One number (0–9)",                      short: "a number",             test: (p) => /[0-9]/.test(p) },
  { id: "sym",   label: "One special character (! @ # $ % & *)", short: "a special character",  test: (p) => /[^A-Za-z0-9\s]/.test(p) },
];
export const pwMissing = (p) => PW_RULES.filter((r) => !r.test(p || ""));
export const pwMessage = (p) => {
  const m = pwMissing(p);
  return m.length ? "Password is missing: " + m.map((r) => r.short).join(", ") + "." : "";
};
