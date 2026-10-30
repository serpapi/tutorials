import { useEffect, useRef, useState } from "react";

// Both endpoints call SerpApi through our server, so the API key stays private
async function fetchFromServer(path, query) {
  const res = await fetch(`${path}?city=${encodeURIComponent(query)}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

function formatPrice(amount, currency) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(amount);
}

// The server sends YYYY-MM-DD; read it as UTC so the day doesn't shift with the user's time zone
function formatDate(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

// Airbnb's image CDN serves the full original by default; ask for a card-sized version
function sizedImage(url) {
  try {
    const sized = new URL(url);
    sized.searchParams.set("im_w", "480");
    return sized.toString();
  } catch {
    return url;
  }
}

function HeartIcon() {
  return (
    <svg className="listing-heart" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 28c7-4.73 14-10 14-17a6.98 6.98 0 0 0-7-7c-1.8 0-3.58.68-4.95 2.05L16 8.1l-2.05-2.05a6.98 6.98 0 0 0-9.9 0A6.98 6.98 0 0 0 2 11c0 7 7 12.27 14 17z" />
    </svg>
  );
}

function ListingCard({ listing }) {
  return (
    <a className="listing-card" href={listing.link} target="_blank" rel="noreferrer">
      <div className="listing-image-wrap">
        {listing.image && (
          <img className="listing-image" src={sizedImage(listing.image)} alt="" loading="lazy" />
        )}
        {listing.badge && <span className="listing-badge">{listing.badge}</span>}
        <HeartIcon />
      </div>

      <div className="listing-heading">
        <span className="listing-title">{listing.title}</span>
        {listing.rating !== null ? (
          <span className="listing-rating">
            ★ {listing.rating}
            {listing.reviews !== null && ` (${listing.reviews})`}
          </span>
        ) : (
          listing.isNew && <span className="listing-rating">★ New</span>
        )}
      </div>
      {listing.description && <p className="listing-muted">{listing.description}</p>}

      {listing.price && (
        <p className="listing-price">
          {listing.oldPrice && <s className="listing-old-price">{listing.oldPrice}</s>}
          <span className="listing-current-price">{listing.price}</span>{" "}
          {listing.priceQualifier}
        </p>
      )}
    </a>
  );
}

function AirbnbSlide({ price, status, error }) {
  if (status !== "ready") {
    return (
      <div className="carousel-image airbnb-slide airbnb-slide-message">
        {status === "loading" ? (
          <p>Checking Airbnb prices…</p>
        ) : (
          <p>Couldn't load Airbnb prices. {error}</p>
        )}
      </div>
    );
  }

  return (
    <div className="carousel-image airbnb-slide">
      <header className="airbnb-summary">
        <p className="airbnb-summary-amount">
          Average Airbnb price: {formatPrice(price.averagePrice, price.currency)}
        </p>
        <p className="airbnb-summary-detail">
          for {price.nights} nights · 1 guest · 1 bedroom · {formatDate(price.checkIn)} –{" "}
          {formatDate(price.checkOut)} · based on {price.listingsCount} listings
        </p>
      </header>

      <div className="listing-grid">
        {price.listings.map((listing) => (
          <ListingCard key={listing.id} listing={listing} />
        ))}
      </div>
    </div>
  );
}

function CityModal({ city, onClose }) {
  const dialogRef = useRef(null);
  const [photos, setPhotos] = useState([]);
  const [status, setStatus] = useState("loading");
  const [index, setIndex] = useState(0);
  const [price, setPrice] = useState(null);
  const [priceStatus, setPriceStatus] = useState("loading");
  const [priceError, setPriceError] = useState("");

  // <dialog> gives us the backdrop, focus handling and Escape-to-close for free
  useEffect(() => {
    dialogRef.current.showModal();
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetchFromServer("/api/photos", city.query)
      .then((data) => {
        if (cancelled) return;
        setPhotos(data.photos);
        setStatus("ready");
      })
      .catch((error) => {
        console.error(`Could not load photos for ${city.name}`, error);
        if (!cancelled) setStatus("error");
      });

    // Fetched alongside the photos; it fills the last slide when it arrives
    fetchFromServer("/api/airbnb/listings", city.query)
      .then((data) => {
        if (cancelled) return;
        setPrice(data);
        setPriceStatus("ready");
      })
      .catch((error) => {
        console.error(`Could not load Airbnb prices for ${city.name}`, error);
        if (cancelled) return;
        setPriceError(error.message);
        setPriceStatus("error");
      });

    return () => {
      cancelled = true;
    };
    // Depend on the query, not the city object, so re-selecting the same city doesn't refetch
  }, [city.query, city.name]);

  // Clicks on the dialog element itself (not its contents) land on the backdrop
  function handleBackdropClick(event) {
    if (event.target === dialogRef.current) dialogRef.current.close();
  }

  // One slide per photo, then the price slide last
  const slideCount = photos.length + 1;
  const photo = photos[index];

  function showSlide(offset) {
    setIndex((current) => (current + offset + slideCount) % slideCount);
  }

  return (
    <dialog
      ref={dialogRef}
      className="city-modal"
      onClose={onClose}
      onClick={handleBackdropClick}
    >
      <header className="city-modal-header">
        <h2>{city.name}</h2>
        <button
          className="city-modal-close"
          onClick={() => dialogRef.current.close()}
          aria-label="Close"
        >
          ×
        </button>
      </header>

      {status === "loading" && <p className="city-modal-message">Loading photos…</p>}
      {status === "error" && (
        <p className="city-modal-message">Couldn't load photos for this city.</p>
      )}
      {status === "ready" && photos.length === 0 && (
        <p className="city-modal-message">No photos found for this city.</p>
      )}

      {status !== "loading" && (
        <div className="carousel">
          <div className="carousel-frame">
            {photo ? (
              <img
                className="carousel-image"
                src={photo.url}
                alt={photo.title || `${city.name}, photo ${index + 1} of ${photos.length}`}
                // Some sites block their full-size images from loading elsewhere; fall back to
                // Google's thumbnail
                onError={(event) => {
                  if (event.currentTarget.src !== photo.thumbnail) {
                    event.currentTarget.src = photo.thumbnail;
                  }
                }}
              />
            ) : (
              <AirbnbSlide price={price} status={priceStatus} error={priceError} />
            )}

            {slideCount > 1 && (
              <>
                <button
                  className="carousel-button carousel-prev"
                  onClick={() => showSlide(-1)}
                  aria-label="Previous slide"
                >
                  ‹
                </button>
                <button
                  className="carousel-button carousel-next"
                  onClick={() => showSlide(1)}
                  aria-label="Next slide"
                >
                  ›
                </button>
                <div className="carousel-dots">
                  {Array.from({ length: slideCount }, (_, i) => (
                    <button
                      key={i}
                      className={i === index ? "carousel-dot active" : "carousel-dot"}
                      onClick={() => setIndex(i)}
                      aria-label={i < photos.length ? `Show photo ${i + 1}` : "Show average price"}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Credit the site each image came from */}
          {photo?.source && (
            <p className="carousel-credit">
              Photo from{" "}
              <a href={photo.link} target="_blank" rel="noreferrer">
                {photo.source}
              </a>
            </p>
          )}
        </div>
      )}
    </dialog>
  );
}

export default CityModal;
