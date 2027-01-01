// Forgiving input for the registration form. Used by the form and, for the same result, by the server.

/** Capitals; no spaces, dashes, slashes or dots. */
export const cleanEnrollment = (v: string) => v.toUpperCase().replace(/[\s\-/.]/g, "");
export const enrollmentOk = (clean: string) => /^[A-Z0-9]{6,20}$/.test(clean);

export const ENROLLMENT_EXAMPLE = "BTXX25O0000";
/** When false, the form asks once "Is this right?" and the admin list shows "check". */
export const enrollmentLooksUsual = (clean: string) => /^[A-Z]{4}\d{2}[A-Z0-9]\d{4}$/.test(clean);

/** The 10 digits, or null. */
export function cleanPhone(v: string) {
  const digits = v.trim().replace(/[\s\-]/g, "").replace(/^(\+91|91|0)(?=\d{10}$)/, "");
  return /^\d{10}$/.test(digits) ? digits : null;
}

/** The branches people can pick. The server accepts only these. */
export const BRANCHES = [
  "Artificial Intelligence",
  "Artificial Intelligence & Data Science",
  "Artificial Intelligence & Machine Learning",
  "Artificial Intelligence & Robotics",
  "Chemical Engineering",
  "Civil Engineering",
  "Computer Science & Business Systems",
  "Computer Science & Design",
  "Computer Science & Engineering",
  "Computer Science & Technology",
  "Electrical & Computer Engineering",
  "Electrical Engineering",
  "Electronics & Telecommunication Engineering",
  "Electronics Engineering",
  "Information Technology",
  "Internet of Things",
  "Mathematics & Computing",
  "Mechanical Engineering",
  "B.Architecture",
  "M.Tech",
  "MBA",
  "MCA",
  "Other",
];
export const YEARS = [1, 2, 3, 4];
export const YEAR_NAMES: Record<number, string> = { 1: "1st", 2: "2nd", 3: "3rd", 4: "4th" };

export const cleanEmail = (v: string) => v.trim().toLowerCase();

const NAMES: Record<string, string> = {
  gmial: "gmail", gmai: "gmail", gmal: "gmail", gamil: "gmail", gnail: "gmail", gmaill: "gmail", gmil: "gmail",
  yaho: "yahoo", yahooo: "yahoo", yhoo: "yahoo", outlok: "outlook", outloook: "outlook", hotmal: "hotmail", hotmial: "hotmail",
};
/** A better address when the ending has an obvious slip, else null. Offer it, never force it. */
export function suggestEmail(v: string) {
  const email = cleanEmail(v);
  const [, user, name, ending] = email.match(/^([^@]+)@([^.@]+)\.([^@]+)$/) ?? [];
  if (!user) return null;
  const fixedName = Object.hasOwn(NAMES, name) ? NAMES[name] : name;
  const common = ["gmail", "yahoo", "outlook", "hotmail"].includes(fixedName);
  const slip = common ? /^(con|cmo|comm|vom|co|cm|om)$/ : /^(con|cmo|comm|vom)$/;
  const fixed = `${user}@${fixedName}.${ending.replace(slip, "com")}`;
  return fixed === email ? null : fixed;
}
