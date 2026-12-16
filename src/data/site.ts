export const site = {
  name: "MYRIAD",
  tagline: "Everything digital. One venture.",
  founder: "Udit Vashisht",
  founderRole: "Founder",
  description:
    "MYRIAD designs and builds websites, web apps, AI agents, automation, research tools and 3D experiences. Clear scope, fixed price and full handover, direct with the founder.",
  emailKey: import.meta.env.PUBLIC_WEB3FORMS_ACCESS_KEY ?? "",
  emailAddress: import.meta.env.PUBLIC_CONTACT_EMAIL || "romeoxrizz@gmail.com",
};

/** One venture, one catalogue: MYRIAD sells every kind of digital work. */
export const venture = {
  name: "MYRIAD",
  kicker: "The ultimate venture",
  headline: "Everything digital. One venture.",
  summary:
    "MYRIAD is one venture with one catalogue: anything digital. Sites, stores, apps, dashboards, AI agents, automation, research, 3D, brand, audio, prompt packs and finished products. If it runs on a screen, we sell it and we build it.",
  promise:
    "We work only with people who want to build something and want their problems solved fast.",
};

export type Offer = {
  slug: string;
  title: string;
  blurb: string;
  points: string[];
};

export const offers: Offer[] = [
  {
    slug: "websites",
    title: "Websites and stores",
    blurb:
      "Cinematic marketing sites and online shops that load fast, read well and turn visitors into customers.",
    points: ["Landing pages", "Multi-page sites", "Online stores", "SEO setup"],
  },
  {
    slug: "web-apps",
    title: "Web apps and dashboards",
    blurb:
      "Working tools that replace spreadsheets and slow manual steps: dashboards, portals, internal systems and APIs.",
    points: ["Dashboards", "Internal tools", "Customer portals", "API integrations"],
  },
  {
    slug: "ai-agents",
    title: "AI agents and automation",
    blurb:
      "Assistants, local AI agents and workflow automations that handle research, reporting, inbox and repeat work — on your machine or in the cloud.",
    points: ["Cloud AI agents", "Local AI agents", "Workflow automation", "Tool integrations"],
  },
  {
    slug: "research",
    title: "Research and information",
    blurb:
      "Finding what is hard to find from public and licensed sources: lost or rare books, records, companies and markets, delivered as a brief you can check.",
    points: ["Lost and rare book finding", "Public-record research", "Company and market research", "Source-checked briefs"],
  },
  {
    slug: "3d-motion",
    title: "3D, motion and shaders",
    blurb:
      "WebGL scenes, shader art and scroll stories that hold attention and still run on normal hardware.",
    points: ["WebGL scenes", "Shader art", "Scroll stories", "Product visuals"],
  },
  {
    slug: "brand",
    title: "Brand and design",
    blurb:
      "Identity, design systems and interfaces with accessible states from the first screen, not added at the end.",
    points: ["Identity", "Design systems", "UI design", "Motion rules"],
  },
  {
    slug: "products",
    title: "Digital products and packs",
    blurb:
      "Finished goods packaged for you to keep or sell: prompt packs, guides, templates, toolkits and product builds.",
    points: ["Prompt packs", "Guides and courses", "Templates and toolkits", "Product builds"],
  },
  {
    slug: "audio",
    title: "Audio and music",
    blurb:
      "Original music, sound design and AI music workflows, from a first idea to a finished, release-ready file.",
    points: ["Original music", "Sound design", "AI music workflows", "Podcasts and voice"],
  },
];

/**
 * Real, verifiable MYRIAD products. Each entry is backed by a public repository
 * and, where one exists, a screenshot of the running application.
 */
export type Project = {
  name: string;
  kind: string;
  what: string;
  points: string[];
  note: string;
  tech: string;
  image?: string;
  mark?: string;
  sourceUrl: string;
};

export const projects: Project[] = [
  {
    name: "MYRIAD AccessCheck",
    kind: "Web app · Flask",
    what:
      "An accessibility checker for static HTML. Give it a public page or upload a file and it returns the findings, the WCAG 2.2 guidance behind each one and the fix.",
    points: [
      "Checks alt text, form labels, headings, language, title, ARIA, contrast and tables",
      "Shows a rule ID, severity, location, impact and a concrete fix for each finding",
      "Sends reports out as JSON, CSV or a standalone HTML file",
      "Runs on 127.0.0.1 and keeps scan history in a local SQLite file",
    ],
    note:
      "The score is a transparent heuristic, not a WCAG score, and the README says so. Static parsing does not run JavaScript or render CSS.",
    tech: "Python · Flask · BeautifulSoup",
    image: `${import.meta.env.BASE_URL}work/myriad-accesscheck.webp`,
    sourceUrl: "https://github.com/Romeoxrizz/myriad-accesscheck",
  },
  {
    name: "MYRIAD FileGuard",
    kind: "Local web app · Python",
    what:
      "A duplicate file and disk-space analyser for people who are afraid a cleaner will delete the wrong thing. It proves which files are identical, then moves anything you remove into a quarantine folder.",
    points: [
      "Three-stage funnel: same size, then head and tail hash, then full SHA-256",
      "Storage breakdown per category and per folder, plus a large-file table",
      "Deletion is two-step and reversible: prepare, confirm with a single-use token, quarantine",
      "Pure standard library, no runtime dependencies, no outbound requests",
    ],
    note:
      "The server binds to 127.0.0.1 only. Nothing is erased until you explicitly purge the quarantine.",
    tech: "Python · standard library only",
    image: `${import.meta.env.BASE_URL}work/myriad-fileguard.webp`,
    sourceUrl: "https://github.com/Romeoxrizz/myriad-fileguard",
  },
  {
    name: "MYRIAD MetadataGuard",
    kind: "Desktop app · PySide6",
    what:
      "A local desktop tool that inspects the hidden metadata in images, documents, audio and video, flags the privacy risks, and writes a cleaned copy next to the original.",
    points: [
      "Reads metadata through ExifTool and groups it by GPS, author, device, time and software",
      "Classifies the risk as low, medium or high, with GPS as high",
      "Cleans a copy, then re-inspects the output and reports what is left",
      "Exports CSV or JSON reports; history keeps file names only, never full paths or values",
    ],
    note:
      "Format limits are stated in the README: removal is format-dependent and is not forensic-grade sanitization.",
    tech: "Python · PySide6 · ExifTool",
    mark: `${import.meta.env.BASE_URL}work/myriad-metadataguard.svg`,
    sourceUrl: "https://github.com/Romeoxrizz/myriad-metadataguard",
  },
];

export const services = [
  {
    icon: "code",
    title: "Custom software",
    body: "Dashboards, internal tools, automation and APIs. Built to your process, not to a template.",
    points: ["Web apps", "Admin dashboards", "Automations", "API integrations"],
  },
  {
    icon: "globe",
    title: "Websites and stores",
    body: "Fast, cinematic marketing sites and shops. Static where possible, so pages load in under two seconds.",
    points: ["Landing pages", "Multi-page sites", "Commerce", "SEO setup"],
  },
  {
    icon: "agent",
    title: "AI agents and automation",
    body: "Cloud assistants, local AI agents and workflow automations that take repeat work off your desk and keep data where you choose.",
    points: ["Cloud AI agents", "Local AI agents", "Workflow automation", "Tool integrations"],
  },
  {
    icon: "search",
    title: "Research and information",
    body: "Lost, rare and out-of-print books, public records, companies and markets, searched from public and licensed sources and delivered as a source-checked brief.",
    points: ["Lost and rare book finding", "Public records", "Company and market research", "Source-checked briefs"],
  },
  {
    icon: "cube",
    title: "3D and motion",
    body: "Interactive 3D scenes, shaders and scroll choreography that run well on normal hardware.",
    points: ["WebGL scenes", "Shader art", "Scroll stories", "Product visuals"],
  },
  {
    icon: "music",
    title: "Audio and music",
    body: "Original music, sound design and AI music workflows, from the first idea to a finished, release-ready file.",
    points: ["Original music", "Sound design", "AI music workflows", "Podcasts and voice"],
  },
  {
    icon: "brush",
    title: "Brand and design",
    body: "Identity, design systems and interface design with accessible states from the start.",
    points: ["Identity", "Design systems", "UI design", "Motion rules"],
  },
  {
    icon: "cart",
    title: "Digital products and packs",
    body: "Finished goods packaged for you to keep or sell: prompt packs, guides, templates, toolkits and full product builds.",
    points: ["Prompt packs", "Guides and courses", "Templates and toolkits", "Product builds"],
  },
];

/**
 * Live ventures built by people we work with. Copy is taken only from each
 * venture's own public page; links open the live site in a new tab.
 */
export type VentureLink = {
  slug: string;
  name: string;
  kicker: string;
  blurb: string;
  points: string[];
  url: string;
  note: string;
};

export const ventures: VentureLink[] = [
  {
    slug: "myriad-music-studio",
    name: "Myriad Music Studio",
    kicker: "Private AI music studio",
    blurb:
      "Prompt to mastered record on your own hardware. Signed-in licence access only — Razorpay and PayPal rails.",
    points: ["Prompt to mastered record", "Runs on your own hardware", "Licensed per seat"],
    url: "https://myriadmusicstudio.pages.dev/",
    note: "Founded by Udit Vashisht · AURENOX",
  },
  {
    slug: "myriad-leads",
    name: "Myriad Leads",
    kicker: "Business lead discovery and management",
    blurb:
      "Discover, qualify and manage business leads from real public sources — maps, knowledge bases, regulatory filings and trade directories — with a source link behind every record.",
    points: ["OpenStreetMap and Wikidata", "SEC EDGAR public filings", "Source-attributed lists and CSV export"],
    url: "https://myriadlead.pages.dev/",
    note: "Built and maintained by Udit Vashisht",
  },
];
