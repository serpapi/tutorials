import { useEffect, useRef, useState } from "react";
import {
  SORT_OPTIONS,
  getAverageChannelViews,
  getChannelLink,
  getPercentageOfViews,
  getPillColor,
  getViewMultiplier,
  loadSavedChannels,
  sortVideos,
  storeSavedChannels,
} from "./utils";

function App() {
  const [message, setMessage] = useState("Loading...");
  const [query, setQuery] = useState("");
  const [response, setResponse] = useState(null);
  const [loading, setLoading] = useState(false);
  const [engagement, setEngagement] = useState({});
  const [sortBy, setSortBy] = useState(null);
  const [searchedQuery, setSearchedQuery] = useState("");
  const [savedChannels, setSavedChannels] = useState(loadSavedChannels);
  const searchId = useRef(0);
  const loadedFromUrl = useRef(false);

  const averageViews = getAverageChannelViews(response?.videos_results);
  const sortedVideos = sortVideos(response?.videos_results, sortBy, engagement);
  const isSaved = savedChannels.some(
    (channel) => channel.query.toLowerCase() === searchedQuery.toLowerCase()
  );

  // Fetch likes and comments for each video independently so its pills appear as soon as its request finishes.
  // Results from an older search are ignored if a new search has started since.
  const fetchEngagement = (videos = [], id) => {
    videos.forEach((video) => {
      fetch(`/api/engagement?videoId=${encodeURIComponent(video.video_id)}`)
        .then((res) => res.json())
        .then((data) => {
          if (searchId.current !== id || data.error) return;
          setEngagement((prev) => ({ ...prev, [video.video_id]: data }));
        })
        .catch(() => {});
    });
  };

  const runSearch = (searchQuery) => {
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    const id = ++searchId.current;
    setQuery(trimmed);
    setSearchedQuery(trimmed);
    setLoading(true);
    setResponse(null);
    setEngagement({});
    // Keep the URL in sync so the current channel can be reloaded or shared.
    window.history.replaceState(null, "", getChannelLink(trimmed));
    fetch(`/api/search?query=${encodeURIComponent(trimmed)}`)
      .then((res) => res.json())
      .then((data) => {
        if (searchId.current !== id) return;
        setResponse(data);
        fetchEngagement(data.videos_results, id);
      })
      .catch(() => setResponse({ error: "Could not reach the server" }))
      .finally(() => setLoading(false));
  };

  // Load the channel from the URL (e.g. a saved link opened in a new tab) once on page load.
  // The ref stops StrictMode's second effect run in development from repeating the SerpApi calls.
  useEffect(() => {
    if (loadedFromUrl.current) return;
    loadedFromUrl.current = true;
    const channel = new URLSearchParams(window.location.search).get("channel");
    if (channel) runSearch(channel);
  }, []);

  const handleSubmit = (e) => {
    e.preventDefault();
    runSearch(query);
  };

  const handleSave = () => {
    const updated = [
      ...savedChannels,
      { query: searchedQuery, title: response.channel_results.title },
    ];
    setSavedChannels(updated);
    storeSavedChannels(updated);
  };

  // Open saved links in place instead of reloading the page; modified clicks (new tab etc.) still work normally.
  const handleSavedClick = (e, channelQuery) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    runSearch(channelQuery);
  };

  return (
    <div className="layout">
      <aside className="sidebar">
        <h2>Saved channels</h2>
        {savedChannels.length === 0 ? (
          <p className="sidebar-empty">No saved channels yet</p>
        ) : (
          <ul>
            {savedChannels.map((channel) => (
              <li key={channel.query}>
                <a
                  href={getChannelLink(channel.query)}
                  onClick={(e) => handleSavedClick(e, channel.query)}
                >
                  {channel.title}
                </a>
              </li>
            ))}
          </ul>
        )}
      </aside>
      <main>
        <h1>ViewFinder</h1>
        <form onSubmit={handleSubmit}>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter a YouTube channel"
          />
          <button type="submit" disabled={loading}>
            {loading ? "Loading..." : "Submit"}
          </button>
        </form>
        {loading && <p>Loading...</p>}
        {response?.error && <p>{response.error}</p>}
        {response?.channel_results?.title && (
          <div className="channel-header">
            <h2 className="channel-name">{response.channel_results.title}</h2>
            <button type="button" className="save-button" onClick={handleSave} disabled={isSaved}>
              {isSaved ? "Saved" : "Save"}
            </button>
          </div>
        )}
        {response?.videos_results && (
          <div className="sort-bar">
            <span>Sort by:</span>
            {SORT_OPTIONS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                className={`sort-pill ${sortBy === key ? "active" : ""}`}
                // Clicking the active pill again goes back to the original order.
                onClick={() => setSortBy(sortBy === key ? null : key)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {response?.videos_results && (
          <div className="video-grid">
            {sortedVideos.map((video) => {
              const multiplier = getViewMultiplier(video.extracted_views, averageViews);
              // Prefer the view count from the engagement call so likes, comments and views are from the same moment.
              const details = engagement[video.video_id];
              const views = details?.views ?? video.extracted_views;
              const likePercentage = getPercentageOfViews(details?.likes, views);
              const commentPercentage = getPercentageOfViews(details?.comments, views, 2);
              return (
                <a key={video.video_id} href={video.link} target="_blank" rel="noreferrer">
                  <img src={video.thumbnail.static} alt={video.title} />
                  <p>{video.title}</p>
                  <p className="video-meta">
                    {video.views} • {video.published_date}
                  </p>
                  <div className="pills">
                    {multiplier !== null && (
                      <span className={`view-pill ${getPillColor(multiplier)}`}>
                        {multiplier}x
                      </span>
                    )}
                    {likePercentage !== null && (
                      <span className="view-pill likes">{likePercentage}% likes</span>
                    )}
                    {commentPercentage !== null && (
                      <span className="view-pill comments">{commentPercentage}% comments</span>
                    )}
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
