export const runtime = "nodejs";

// Photo d'un joueur (buteurs, passeurs) : photo détourée de TheSportsDB, sinon l'image de sa page Wikipédia.
// Réponse gardée 30 jours par Vercel ; un échec seulement 1 jour.
const CACHE = "public, s-maxage=2592000, stale-while-revalidate=604800";
const SPORT: Record<string, string> = { football: "Soccer", basketball: "Basketball", hockey: "Ice Hockey" };
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();

async function fromSportsDb(name: string, sport: string) {
  try {
    const r = await fetch(`https://www.thesportsdb.com/api/v1/json/123/searchplayers.php?p=${encodeURIComponent(name.replace(/\s+/g, "_"))}`, {
      next: { revalidate: 2592000 },
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return null;
    const list = ((await r.json().catch(() => null))?.player ?? []) as { strPlayer?: string; strSport?: string; strCutout?: string; strThumb?: string; strRender?: string }[];
    const ok = list.filter((p) => (!p.strSport || p.strSport === SPORT[sport]) && plain(p.strPlayer ?? "") === plain(name));
    const p = ok.find((x) => x.strCutout || x.strRender) ?? ok.find((x) => x.strThumb);
    return p ? (p.strCutout || p.strRender || p.strThumb || null) : null;
  } catch {
    return null;
  }
}

async function fromWikipedia(name: string) {
  try {
    const r = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(name)}&prop=pageimages&pithumbsize=400&format=json&redirects=1`,
      { headers: { "User-Agent": "PronoRadar/1.0 (sports app)" }, next: { revalidate: 2592000 }, signal: AbortSignal.timeout(6000) },
    );
    if (!r.ok) return null;
    const pages = Object.values(((await r.json().catch(() => null))?.query?.pages ?? {}) as Record<string, { thumbnail?: { source?: string } }>);
    return pages[0]?.thumbnail?.source ?? null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams;
  const name = (p.get("name") ?? "").trim().slice(0, 60);
  const sport = SPORT[p.get("sport") ?? ""] ? p.get("sport")! : "football";
  if (name.split(/\s+/).length < 2 && name.length < 4) return Response.json({ url: null });
  const cutout = await fromSportsDb(name, sport);
  const url = cutout ?? (await fromWikipedia(name));
  return Response.json({ url, cutout: Boolean(cutout) }, { headers: { "Cache-Control": url ? CACHE : "public, s-maxage=86400" } });
}
