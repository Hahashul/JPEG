// The contract between server and screens. Amounts are whole rupees, dates are ISO strings,
// and null means "not set yet" (show "To be announced").

export type ErrorCode =
  | "invalid" // see `field`
  | "limited" // too many tries, wait
  | "not_logged_in"
  | "forbidden"
  | "closed"
  | "known_email" // tell them to log in and add an event
  | "known_enrollment"
  | "quote_expired" // show the contact person
  | "same_screenshot"
  | "bad_image"
  | "wrong_login"
  | "link_used"
  | "wrong_code"
  | "team_full"
  | "already_in_team"
  | "in_team" // take the person out of the team first
  | "has_photo" // the JPEG photo is already in
  | "not_found"
  | "preview_outdated" // preview the teams again
  | "failed";

/** Every action returns this. `message` is ready to show to the user. */
export type Result<T = null> =
  | { ok: true; data: T }
  | { ok: false; code: ErrorCode; message: string; field?: string };

/** The address to open after login. The server chooses it, so screens hold no role names. */
export type AfterLogin = { next: string };

export type EventInfo = {
  id: string; // "treasure_hunt", "rps", "jpeg", or a later event
  name: string;
  type: "team" | "solo";
  price: number;
  minTeam: number;
  maxTeam: number;
  day: string | null; // 2027-01-30
  startTime: string | null; // 10:00
  description: string;
  rules: string;
  schedule: string; // empty: show "To be announced"
  prizes: string;
  open: boolean;
  contact: Contact; // this event's own contact, name and phone both null when not set
};

export type Contact = { name: string | null; phone: string | null };
export type Announcement = { id: string; title: string; body: string; published: boolean; createdAt: string; editedAt: string };
export type Faq = { question: string; answer: string };

export type Winner = { place: number; names: string[] }; // a team shows all its members
export type PublicResult = { eventId: string; eventName: string; winners: Winner[] }; // published events only
export type GalleryPhoto = { name: string; url: string };

export type Landing = {
  siteOpen: boolean;
  eventDate: string | null; // 2027-01-30, for the countdown
  schedule: string | null; // overall; per event: events[].schedule
  prizes: string | null;
  previewTitle: string | null; // for link previews. null: use the site name, the tagline and the placeholder picture
  previewDescription: string | null;
  previewImage: string | null; // a full https address
  results: PublicResult[];
  galleryOn: boolean; // show the gallery section, its photos come from getGallery()
  events: EventInfo[];
  allThreePrice: number;
  venue: string | null;
  contact: Contact;
  tagline: string | null;
  about: string | null;
  privacyNote: string | null;
  announcements: Announcement[];
  faq: Faq[];
};

export type PersonDetails = {
  name: string;
  enrollment: string;
  email: string;
  phone: string;
  branch: string;
  year: number;
};

/** `trap` is the value of a hidden field that people never see. Only bots fill it in. */
export type RegistrationForm = PersonDetails & { eventIds: string[]; trap: string };

/** A one-off place to put one image. Pass it to uploadImage in frontend/upload.ts. */
export type UploadLink = { url: string; maxBytes: number; maxSide: number };

export type Quote = {
  quoteId: string;
  amount: number;
  qrSrc: string; // for <img src>
  upiId: string;
  payeeName: string | null;
  expiresAt: string;
  upload: UploadLink;
};
export type QuoteSubmission = { quoteId: string; fingerprint: string };

export type ImageLink = { url: string; expiresAt: string };

export type Team = {
  id: string;
  code: string; // TEAM-01, given once and never changed. joinCode is the secret code for joining.
  joinCode: string;
  members: { id: string; code: string | null; name: string; leader: boolean }[];
  incomplete: boolean;
};

export type Dashboard = {
  registered: boolean; // false: an admin only sent this email a login. Show "not registered yet" and a link to /register
  person: PersonDetails & { isAdmin: boolean; code: string | null }; // code: JPEG-001, given at the first event registration, never changed; null before that
  certificates: boolean; // on: each event can have a printable certificate
  events: (Omit<EventInfo, "price"> & { registeredAt: string; whatsappLink: string | null; place: number | null })[]; // place: from published results
  canAdd: EventInfo[];
  venue: string | null;
  contact: Contact;
  announcements: Announcement[];
  payments: { id: string; amount: number; paidAt: string; hasImage: boolean }[]; // image: viewScreenshot(id)
  team: Team | null;
  canJoinTeam: boolean;
  photoForm: { open: boolean; deadline: string | null; submittedAt: string | null } | null; // null = not in JPEG
};

// Admin. No amounts or saved prices in any of these types.

export type AdminPerson = PersonDetails & {
  id: string;
  code: string | null; // JPEG-001, given at the first event registration, never changed; null before that; listPeople search finds it
  isAdmin: boolean; // an admin added by name and email has empty details and year 0
  checkEnrollment: boolean; // does not look like the usual number, show "check"
  eventIds: string[];
  registeredAt: string;
  payments: { id: string; paidAt: string; late: boolean; hasImage: boolean }[];
  passwordSet?: boolean; // chose a password through the site; missing until the password-set migration is run
  loginEmail: { status: "waiting" | "sending" | "sent" | "failed"; attempts: number; sentAt: string | null } | null;
};
export type Page<T> = { rows: T[]; total: number; page: number; pageSize: number };
export type DownloadFile = { filename: string; content: string };

export type EventDetails = Pick<EventInfo, "id" | "name" | "day" | "startTime" | "description" | "rules" | "schedule" | "prizes"> & {
  whatsappLink: string | null; // only people registered for the event see it
  contact: Contact;
};
export type SiteSettings = {
  venue: string | null;
  contact: Contact;
  tagline: string | null;
  about: string | null;
  privacyNote: string | null;
  eventDate: string | null;
  schedule: string | null;
  prizes: string | null;
  previewTitle: string | null;
  previewDescription: string | null;
  previewImage: string | null;
  dailyEmailCap: number;
  events: EventDetails[];
};
export type AdminSettings = SiteSettings & {
  announcements: Announcement[]; // drafts too
  faq: Faq[];
  photoForm: { open: boolean; deadline: string | null };
  certificates: boolean;
  galleryPublished: boolean;
};
export type PhotoRow = { personId: string; code: string | null; name: string; enrollment: string; submittedAt: string; show: boolean; hasCopy: boolean };
export type AdminResult = {
  eventId: string;
  eventName: string;
  published: boolean;
  winners: (Winner & { personId: string | null; teamId: string | null })[];
};

// Owner page only. Never import these actions in a screen that others can open.

export type Prices = { events: { id: string; price: number }[]; allThreePrice: number; clubFee: number };
export type OwnerSettings = {
  siteOpen: boolean;
  events: { id: string; name: string; open: boolean }[];
  prices: Prices;
  upiId: string | null;
  payeeName: string | null;
  admins: { personId: string; name: string; email: string; passwordSet?: boolean }[];
};
export type Money = {
  total: number;
  perEvent: { id: string; name: string; people: number; amount: number }[];
  allThreeDiscount: number;
  removedEvents: number; // paid for events that an admin later took off. Not part of the total: total = perEvent - allThreeDiscount
  signUpsPerDay: { day: string; people: number }[];
  allThreePeople: number;
  otherPeople: number;
};
export type TeamPlan = {
  previewId: string;
  filled: { teamId: string; teamCode: string; joinCode: string; members: string[]; added: string[] }[]; // names
  made: { members: string[] }[];
  left: string[];
};
export type Backup = DownloadFile & { images: { filename: string; url: string }[] };
