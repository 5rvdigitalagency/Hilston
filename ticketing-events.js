/* Hilston Park staging: published events are read from the ticketing application. */
(function () {
  "use strict";
  const HOME = document.querySelector("[data-ticketing-home]");
  const LIST = document.querySelector("[data-ticketing-list]");
  if (!HOME && !LIST) return;
  const ticketingOrigin = "https://hilston-park-ticketing.vercel.app";
  const formatDate = (value) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime())
      ? new Intl.DateTimeFormat("en-GB", {day: "numeric", month: "short", year: "numeric"}).format(date)
      : "Date to be confirmed";
  };
  function node(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text != null) el.textContent = String(text);
    return el;
  }
  function bookingHref(event) {
    // Only trust booking links served by the ticketing domain.
    for (const value of [event.bookingUrl, event.ticketUrl, event.url]) {
      if (typeof value !== "string" || !value) continue;
      try {
        const link = new URL(value, ticketingOrigin);
        if (link.origin === ticketingOrigin && link.protocol === "https:") return link.href;
      } catch {}
    }
    // The public events catalogue is always available as a fall-back.
    return ticketingOrigin + "/events";
  }
  function card(event) {
    const article = node("article", "hp-feed-card");
    const link = node("a", "hp-feed-card-link");
    link.href = bookingHref(event);
    link.setAttribute("aria-label", "View tickets for " + String(event.title || "event"));
    const imageUrl = event.imageUrl || (event.attachments || []).find(a => String(a.contentType || "").startsWith("image/"))?.url;
    if (imageUrl) {
      try {
        const image = new URL(imageUrl, ticketingOrigin);
        if (image.protocol === "https:") {
          const img = node("img", "hp-feed-card-image");
          img.src = image.href;
          img.alt = event.title ? String(event.title) + " event" : "Hilston Park event";
          img.loading = "lazy";
          img.decoding = "async";
          link.append(img);
        }
      } catch {}
    }
    const content = node("div", "hp-feed-card-content");
    content.append(node("span", "hp-feed-date", formatDate(event.startsAt || event.startDate)));
    content.append(node("h3", "hp-feed-title", event.title || "Upcoming event"));
    if (event.venue) content.append(node("p", "hp-feed-venue", event.venue));
    if (event.description) content.append(node("p", "hp-feed-description", String(event.description).replace(/<[^>]*>/g, "").slice(0, 170)));
    content.append(node("span", "hp-feed-cta", event.soldOut ? "View event details" : "View event & book tickets"));
    link.append(content);
    article.append(link);
    return article;
  }
  function render(container, events) {
    container.replaceChildren(...events.map(card));
  }
  async function init() {
    try {
      const response = await fetch("/api/events", { headers: {Accept: "application/json"}, cache: "no-store" });
      if (!response.ok) throw new Error("Event catalogue unavailable");
      const payload = await response.json();
      const now = Date.now();
      const events = (Array.isArray(payload.events) ? payload.events : [])
        .filter(e => e && e.published !== false && !e.archived && (e.endsAt || e.startsAt) && Date.parse(e.endsAt || e.startsAt) >= now)
        .sort((a, b) => Date.parse(a.startsAt || 0) - Date.parse(b.startsAt || 0));
      if (!events.length) {
        if (HOME) HOME.closest(".hp-feed-home")?.remove();
        if (LIST) LIST.replaceChildren(node("p", "hp-feed-empty", "No upcoming ticketed events are currently available. Please check again soon."));
        return;
      }
      if (HOME) {
        render(HOME, events.slice(0, 6));
        HOME.closest(".hp-feed-home")?.removeAttribute("hidden");
      }
      if (LIST) {
        render(LIST, events);
        LIST.closest(".hp-feed-list-section")?.removeAttribute("hidden");
      }
    } catch (error) {
      // Do not show fake events, and do not interfere with existing website navigation.
      if (HOME) HOME.closest(".hp-feed-home")?.remove();
      if (LIST) LIST.replaceChildren(node("p", "hp-feed-empty", "Upcoming ticketed events are temporarily unavailable. Please try again later."));
      console.warn("Hilston Park events feed unavailable", error);
    }
  }
  document.addEventListener("DOMContentLoaded", init, {once:true});
})();