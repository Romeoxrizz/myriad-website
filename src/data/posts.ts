export type Post = {
  slug: string;
  title: string;
  description: string;
  date: string; // ISO date, YYYY-MM-DD
  tag: string;
  /** Paragraphs. A line that starts with ## becomes a subheading. */
  body: string[];
};

export const posts: Post[] = [
  {
    slug: "how-this-site-is-built",
    title: "How this site is built",
    description:
      "A static Astro site, plain TypeScript, four WebGL effects and no framework. Why we keep it small and what that gives you on a phone.",
    date: "2026-12-14",
    tag: "Build notes",
    body: [
      "This site is a static site. It is built once, on a computer, and the result is a set of plain HTML, CSS and JavaScript files. There is no database behind it and no server that renders a page when you ask for it. That is a deliberate choice, not a shortcut.",
      "## Small on purpose",
      "The code uses Astro for the pages and hand-written TypeScript for the behaviour. There is no React and no component framework on the client. The heavy parts are the WebGL effects: a scroll-driven hero, a lightning cursor, and a gooey button in the header and the contact band. Each effect falls back to plain HTML when WebGL is not available, so the page still works on a weak phone or a machine with no graphics driver.",
      "## Why static is fast",
      "A static file has nothing to compute when it loads. The browser asks for the file, gets it, and shows it. There is no login session, no API round-trip and no database query in the way. On a slow connection that difference is the whole page. It also means the site is cheap to host and hard to break: the files either load or they do not.",
      "## The trade-off",
      "Static means there is no user account and no live data. The contact form posts to an outside service instead of to our own server, and this blog is added as files at build time, not written in a browser panel. For a studio site that is the right trade. If a page needs live data later, that page can load it on its own. The rest of the site stays still and fast.",
      "## What to check yourself",
      "Open the site on a phone and scroll. The header stays at the top, the menu opens and closes with the keyboard, and the pages keep one quiet typeface at a readable size. Those details are the product. A site you can read on a bus is a site that works.",
    ],
  },
  {
    slug: "local-first-tools",
    title: "Local-first tools: built to keep your files yours",
    description:
      "AccessCheck, FileGuard and MetadataGuard run on your own machine and send nothing out. What local-first means in practice, and what each tool does.",
    date: "2026-12-14",
    tag: "Products",
    body: [
      "MYRIAD sells products as well as custom work. Three of them are open source and local-first: AccessCheck, FileGuard and MetadataGuard. Local-first means the tool runs on your computer, on your files, and sends nothing to a server. You can check that yourself, because the source code is public.",
      "## AccessCheck",
      "AccessCheck tests a static HTML page for common accessibility problems: missing alt text, unlabelled form fields, heading order, language, title and contrast-related markup. Each finding shows the rule, the severity and a concrete fix. It also exports the report as JSON, CSV or a single HTML file. It does not score your page as pass or fail. The README says the number is a transparent heuristic, and we keep it that way.",
      "## FileGuard",
      "FileGuard finds duplicate files and shows where your disk space went. It works in three stages, from same size to a full SHA-256 hash, so a match is a real match. Nothing is deleted in one step. You prepare a removal, confirm it with a single-use token, and the files move to a quarantine folder. They stay there until you purge them yourself. The server binds to your own machine only.",
      "## MetadataGuard",
      "MetadataGuard reads the hidden data inside images and documents: GPS position, author, device and dates. It groups what it finds, marks the risk level and writes a cleaned copy next to the original. The copy is checked again after cleaning, and the report says what is left. The limits are stated plainly in the README: cleaning depends on the file format and is not forensic-grade sanitisation.",
      "## Why we build this way",
      "A tool that touches your files should not need your files on someone else's server. Local-first costs us nothing and keeps the risk where it belongs. If you want a tool like this for your team, the custom order page is the way to ask.",
    ],
  },
  {
    slug: "static-first",
    title: "Static first: fast pages, no login",
    description:
      "Most studio sites do not need an account system, a database or a tracking script. What happens when you remove them: faster loads, a wider audience, less to maintain.",
    date: "2026-12-14",
    tag: "Notes",
    body: [
      "A lot of websites carry machinery they never use. A login nobody logs into. A database that only stores a contact form. Analytics that slow the page down and tell the owner little. MYRIAD builds static first, and adds a service only when a page truly needs it.",
      "## Fast is a feature",
      "Speed is not a nice extra. On a phone with a weak signal, three extra seconds is the difference between reading your page and closing it. A static page loads from one file server close to the visitor. There is no queue of queries in front of it. The result is a page that opens quickly on the networks people actually have.",
      "## No account, no friction",
      "This site has no account and asks for none. The contact form takes a name, an email and a message, and the message is checked for spam on the way through. You do not create a password to ask a question. Removing the login removes a screen, a reset flow and a support burden, all at once.",
      "## Less to maintain",
      "Every running system is a thing that can break at 3 a.m. A static site has almost no moving parts: files on a host, built from code in a repository. Updates are a new build, not a migration. When something does go wrong, the fix is a redeploy of files you can read.",
      "## When static is not enough",
      "Static is the default, not a rule. A dashboard, a store with live stock or a tool with shared data needs a server, and we build those too. The point is to choose the smaller system on purpose, then grow only where the work asks for it. Start simple. Stay fast. Add power when a real need shows up.",
    ],
  },
];

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(
    new Date(`${iso}T00:00:00Z`),
  );
