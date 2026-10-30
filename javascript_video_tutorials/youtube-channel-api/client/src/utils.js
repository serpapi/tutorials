// Average views across a channel's videos, using SerpApi's numeric `extracted_views`.
// Videos without a view count (e.g. upcoming premieres) are skipped.
export function getAverageChannelViews(videos = []) {
  const views = videos
    .map((video) => video.extracted_views)
    .filter((count) => typeof count === "number");

  if (views.length === 0) return 0;

  const total = views.reduce((sum, count) => sum + count, 0);
  return Math.round(total / views.length);
}

// How a video's views compare to the channel average, rounded to 1 decimal (e.g. 2, 0.5).
// Returns null when there's no view count or no average to compare against.
export function getViewMultiplier(views, average) {
  if (typeof views !== "number" || !average) return null;
  return Math.round((views / average) * 10) / 10;
}

// Pill color for a multiplier: under 1x is grey, 1x–2x is yellow, over 2x is green.
export function getPillColor(multiplier) {
  if (multiplier < 1) return "grey";
  if (multiplier <= 2) return "yellow";
  return "green";
}

// A count (likes, comments) as a percentage of views, rounded to `decimals` places
// (e.g. 5700 likes / 100000 views -> 5.7). Returns null when there's no count or no views.
export function getPercentageOfViews(count, views, decimals = 1) {
  if (typeof count !== "number" || !views) return null;
  const factor = 10 ** decimals;
  return Math.round((count / views) * 100 * factor) / factor;
}

export const SORT_OPTIONS = [
  { key: "views", label: "Most Watched" },
  { key: "likes", label: "Highest Like Rate" },
  { key: "comments", label: "Highest Comment Rate" },
];

// Sort videos highest first: by total views for "views", and by engagement rate
// (likes or comments divided by views) otherwise. Videos without that data yet go last.
// Returns the original order when no sort is chosen.
export function sortVideos(videos = [], sortBy, engagement = {}) {
  if (!sortBy) return videos;

  const getSortValue = (video) => {
    const details = engagement[video.video_id];
    const views = details?.views ?? video.extracted_views;
    if (sortBy === "views") return typeof views === "number" ? views : -1;

    const count = details?.[sortBy];
    return typeof count === "number" && views ? count / views : -1;
  };

  return [...videos].sort((a, b) => getSortValue(b) - getSortValue(a));
}

const SAVED_CHANNELS_KEY = "savedChannels";

// Saved channels are kept in this browser's localStorage so they survive a page refresh.
export function loadSavedChannels() {
  try {
    return JSON.parse(localStorage.getItem(SAVED_CHANNELS_KEY)) ?? [];
  } catch {
    return [];
  }
}

export function storeSavedChannels(channels) {
  try {
    localStorage.setItem(SAVED_CHANNELS_KEY, JSON.stringify(channels));
  } catch {
    // Storage can be unavailable (e.g. private browsing); the list still works for this session.
  }
}

// Link that opens the app with a channel loaded, e.g. "?channel=serpapi".
export function getChannelLink(query) {
  return `?channel=${encodeURIComponent(query)}`;
}
