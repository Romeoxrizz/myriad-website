type GitHubProfile = {
  login?: string;
  name?: string | null;
  avatar_url?: string;
  bio?: string | null;
  followers?: number;
  following?: number;
  html_url?: string;
};

type GitHubRepo = {
  name: string;
  description?: string | null;
  stargazers_count?: number;
  forks_count?: number;
  language?: string | null;
  html_url?: string;
  updated_at?: string;
  owner?: { login?: string };
};

type EcosystemData = {
  profile: GitHubProfile | null;
  organization: GitHubRepo[] | null;
};

type CachedData = EcosystemData & { savedAt: number };

const CACHE_KEY = "myriad.github.ecosystem.org-only.v2";
const CACHE_TTL = 15 * 60 * 1000;
const FEATURED = [
  "myriad-accesscheck",
  "myriad-fileguard",
  "myriad-metadataguard",
  "myriad-sitemint",
  "myriad-skill-finder",
  "myriad-pixelforge",
  "myriad-apixtract",
  "myriad-get-api",
];

function cachedData(): CachedData | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as CachedData;
    if (!value || typeof value.savedAt !== "number") return null;
    return value;
  } catch {
    return null;
  }
}

function saveData(value: CachedData): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(value));
  } catch {
    // The page still renders live data when storage is disabled or full.
  }
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/vnd.github+json" },
    cache: "default",
  });
  if (!response.ok) {
    if (response.status === 403 || response.status === 429) {
      throw new Error("GitHub is rate limiting requests. Try again later.");
    }
    throw new Error(`GitHub returned ${response.status}.`);
  }
  return (await response.json()) as T;
}

function element<T extends HTMLElement>(root: HTMLElement, selector: string): T | null {
  return root.querySelector<T>(selector);
}

function setText(root: HTMLElement, selector: string, value: string): void {
  const target = element<HTMLElement>(root, selector);
  if (target) target.textContent = value;
}

function formatCount(value: number | undefined): string {
  return new Intl.NumberFormat().format(Number.isFinite(value) ? value! : 0);
}

function formatDate(value: string | undefined): string {
  if (!value) return "Date unavailable";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(date);
}

function safeGitHubUrl(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "github.com" ? url.href : null;
  } catch {
    return null;
  }
}

function updateProfile(root: HTMLElement, profile: GitHubProfile | null): void {
  if (!profile) return;
  const name = profile.name?.trim() || profile.login || "GitHub profile";
  setText(root, "[data-github-name]", name);
  setText(root, "[data-github-bio]", profile.bio?.trim() || "Building useful things across the MYRIAD ecosystem.");
  setText(root, "[data-github-followers]", formatCount(profile.followers));
  setText(root, "[data-github-following]", formatCount(profile.following));

  const profileLink = element<HTMLAnchorElement>(root, "[data-github-profile-link]");
  const profileUrl = safeGitHubUrl(profile.html_url);
  if (profileLink && profileUrl) {
    profileLink.href = profileUrl;
    profileLink.textContent = `@${profile.login || "Romeoxrizz"} ↗`;
  }

  const avatar = element<HTMLImageElement>(root, "[data-github-avatar]");
  if (avatar && profile.avatar_url) {
    try {
      const imageUrl = new URL(profile.avatar_url);
      if (imageUrl.protocol === "https:" && imageUrl.hostname === "avatars.githubusercontent.com") {
        avatar.src = imageUrl.href;
        avatar.alt = `GitHub avatar for ${name}`;
      }
    } catch {
      // Keep the local MYRIAD mark as a graceful avatar fallback.
    }
  }
}

function orderedRepositories(repositories: GitHubRepo[]): GitHubRepo[] {
  return [...repositories].sort((a, b) => {
    const ai = FEATURED.indexOf(a.name.toLowerCase());
    const bi = FEATURED.indexOf(b.name.toLowerCase());
    const rankA = ai < 0 ? FEATURED.length : ai;
    const rankB = bi < 0 ? FEATURED.length : bi;
    if (rankA !== rankB) return rankA - rankB;
    return Date.parse(b.updated_at || "") - Date.parse(a.updated_at || "");
  });
}

function makeRepoCard(repo: GitHubRepo): HTMLElement | null {
  const href = safeGitHubUrl(repo.html_url);
  if (!href) return null;
  const card = document.createElement("article");
  card.className = "ecosystem-repo";

  const top = document.createElement("div");
  top.className = "ecosystem-repo-top";
  const titleWrap = document.createElement("div");
  titleWrap.className = "ecosystem-repo-title-wrap";
  const owner = document.createElement("p");
  owner.className = "mono ecosystem-repo-owner";
  owner.textContent = repo.owner?.login === "Myriad-official" ? "MYRIAD OFFICIAL" : "PROFILE PROJECT";
  const title = document.createElement("a");
  title.className = "ecosystem-repo-name";
  title.href = href;
  title.target = "_blank";
  title.rel = "noopener noreferrer";
  title.textContent = repo.name;
  titleWrap.append(owner, title);
  top.append(titleWrap);

  if (FEATURED.includes(repo.name.toLowerCase())) {
    const badge = document.createElement("span");
    badge.className = "ecosystem-featured";
    badge.textContent = "Featured";
    top.append(badge);
  }

  const description = document.createElement("p");
  description.className = "ecosystem-repo-description";
  description.textContent = repo.description?.trim() || "Description not provided yet.";

  const metadata = document.createElement("div");
  metadata.className = "ecosystem-repo-meta";
  const language = document.createElement("span");
  language.textContent = repo.language || "Language not listed";
  const stars = document.createElement("span");
  const starMark = document.createElement("b");
  starMark.setAttribute("aria-hidden", "true");
  starMark.textContent = "★";
  stars.append(starMark, document.createTextNode(" "));
  stars.append(document.createTextNode(formatCount(repo.stargazers_count)));
  const forks = document.createElement("span");
  const forkMark = document.createElement("b");
  forkMark.setAttribute("aria-hidden", "true");
  forkMark.textContent = "⑂";
  forks.append(forkMark, document.createTextNode(" "));
  forks.append(document.createTextNode(formatCount(repo.forks_count)));
  metadata.append(language, stars, forks);

  const updated = document.createElement("p");
  updated.className = "ecosystem-repo-meta";
  updated.textContent = `Updated ${formatDate(repo.updated_at)}`;
  card.append(top, description, metadata, updated);
  return card;
}

function updateRepositories(root: HTMLElement, organization: GitHubRepo[] | null): void {
  const grid = element<HTMLElement>(root, "[data-github-repos-grid]");
  const recent = element<HTMLOListElement>(root, "[data-github-recent]");
  const repos = orderedRepositories(organization ?? []);
  if (grid) {
    grid.replaceChildren();
    if (organization?.length === 0) {
      const empty = document.createElement("p");
      empty.className = "ecosystem-org-status";
      empty.textContent = "No public repositories were found for Myriad Official.";
      grid.append(empty);
    } else if (repos.length) {
      repos.forEach((repo) => {
        const card = makeRepoCard(repo);
        if (card) grid.append(card);
      });
    } else {
      const pending = document.createElement("p");
      pending.className = "ecosystem-org-status";
      pending.textContent = "Organization repositories are not available right now. Use the link below to browse Myriad Official on GitHub.";
      grid.append(pending);
    }
  }

  if (recent) {
    recent.replaceChildren();
    const latest = [...repos]
      .filter((repo) => repo.updated_at && !Number.isNaN(Date.parse(repo.updated_at)))
      .sort((a, b) => Date.parse(b.updated_at!) - Date.parse(a.updated_at!))
      .slice(0, 3);
    for (const repo of latest) {
      const href = safeGitHubUrl(repo.html_url);
      if (!href) continue;
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = repo.name;
      const date = document.createElement("time");
      date.dateTime = repo.updated_at!;
      date.textContent = `Recently updated · ${formatDate(repo.updated_at)}`;
      item.append(link, date);
      recent.append(item);
    }
  }
}

function updateOrganization(root: HTMLElement, organization: GitHubRepo[] | null, unavailable = false): void {
  const count = organization?.length;
  const stat = element<HTMLElement>(root, "[data-github-org-stat]");
  const status = element<HTMLElement>(root, "[data-github-org-status]");
  if (stat) stat.textContent = count === undefined ? "—" : formatCount(count);
  if (!status) return;
  if (unavailable && count === undefined) {
    status.textContent = "The organization repository list is unavailable right now. Visit Myriad Official on GitHub to browse it.";
  } else if (count === 0) {
    status.textContent = "No public repositories were found for Myriad Official.";
  } else if (unavailable) {
    status.textContent = "Showing the last saved organization list; GitHub could not refresh it just now.";
  } else {
    status.textContent = "";
  }
}

export function initGitHubEcosystem(root: HTMLElement): void {
  const profileEndpoint = root.dataset.profileEndpoint;
  const organizationEndpoint = root.dataset.organizationEndpoint;
  if (!profileEndpoint || !organizationEndpoint) return;

  const cached = cachedData();
  const cachedFresh = cached !== null && Date.now() - cached.savedAt < CACHE_TTL;
  let data: EcosystemData = cached
    ? { profile: cached.profile, organization: cached.organization }
    : { profile: null, organization: null };
  const render = (organizationUnavailable = false) => {
    updateProfile(root, data.profile);
    updateRepositories(root, data.organization);
    updateOrganization(root, data.organization, organizationUnavailable);
  };

  if (cached) render();
  const status = element<HTMLElement>(root, "[data-github-status]");
  const cacheComplete = cached?.profile !== null && cached?.organization !== null;
  if (cachedFresh && cacheComplete) {
    if (status) status.textContent = "Live public data · cached for fifteen minutes to respect GitHub's rate limit.";
    return;
  }
  if (status) status.textContent = cached ? "Refreshing live GitHub data…" : "Loading live GitHub data…";

  void Promise.allSettled([
    fetchJson<GitHubProfile>(profileEndpoint),
    fetchJson<GitHubRepo[]>(organizationEndpoint),
  ]).then((results) => {
    const [profileResult, orgResult] = results;
    const profileFailed = profileResult.status === "rejected";
    const orgFailed = orgResult.status === "rejected";
    if (profileResult.status === "fulfilled") data.profile = profileResult.value;
    if (orgResult.status === "fulfilled") data.organization = orgResult.value;
    const anyFresh = !profileFailed || !orgFailed;
    if (anyFresh) saveData({ ...data, savedAt: Date.now() });
    render(orgFailed);

    if (status) {
      const allFailed = profileFailed && orgFailed;
      status.textContent = allFailed
        ? cached
          ? "GitHub could not be reached. Showing the last saved public data."
          : "GitHub data is unavailable right now. Product links and direct profile links are still available."
        : profileFailed || orgFailed
          ? "Some GitHub data could not refresh. Available and saved data is shown below."
          : "Live public data · profile and organization projects were just refreshed.";
    }
  }).catch(() => {
    if (status) status.textContent = cached
      ? "GitHub could not be reached. Showing the last saved public data."
      : "GitHub data is unavailable right now. Product links and direct profile links are still available.";
  });
}
