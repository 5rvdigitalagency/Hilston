// Public read-only event discovery for the Hilston Park website.
// The ticketing application is the sole source of published, bookable events.
// Do not send any checkout POST requests through this endpoint.
const CATALOGUE_URL = "https://hilston-park-ticketing.vercel.app/api/public/catalogue";
const ORIGIN = "https://hilston-park-ticketing.vercel.app";

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method not allowed" });
  }
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    let response;
    try {
      response = await fetch(CATALOGUE_URL, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) throw new Error("Ticketing catalogue unavailable");
    const body = await response.json();
    if (!Array.isArray(body.events)) throw new Error("Invalid catalogue");
    const events = body.events.filter(event =>
      event && event.published === true &&
      event.archived !== true &&
      event.bookingReady === true &&
      typeof event.id === "string" &&
      /^[0-9a-f-]{36}$/i.test(event.id) &&
      typeof event.title === "string" &&
      typeof event.startsAt === "string"
    ).map(event => ({
      id: event.id,
      title: event.title,
      description: String(event.description || "").slice(0, 1000),
      startsAt: event.startsAt,
      endsAt: event.endsAt || null,
      venue: event.venue || "",
      imageUrl: typeof event.image === "string"
        ? new URL(event.image, ORIGIN).toString() : null,
      bookingUrl: ORIGIN + "/events/" + encodeURIComponent(event.id),
      published: true,
      archived: false,
      soldOut: Number(event.capacity || 0) > 0
        && Number(event.issuedCount || 0) >= Number(event.capacity || 0),
      fromPrice: typeof event.fromPrice === "number" ? event.fromPrice : null,
    }));
    return res.status(200).json({ events });
  } catch (error) {
    console.error("Failed to load ticketing events:", error instanceof Error ? error.message : "Unknown error");
    res.setHeader("Cache-Control", "no-store");
    return res.status(503).json({ events: [], error: "Event listings temporarily unavailable" });
  }
};
