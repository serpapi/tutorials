import express, { json } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { getJson } from 'serpapi';
import { MAX_PHOTOS, STAY_NIGHTS, MAX_LISTINGS } from './constants.js';
import { isPrivateIp, formatDate, addDays, parseCheckIn } from './utils.js';

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(json());
app.get('/api/airbnb/listings', async (req, res) => {
  const { city, checkIn } = req.query;

  if (typeof city !== 'string' || !city.trim()) {
    return res.status(400).json({ error: 'A city is required' });
  }

  const checkInDate = parseCheckIn(checkIn);
  if (!checkInDate) {
    return res.status(400).json({ error: 'checkIn must be a date in YYYY-MM-DD format' });
  }
  const checkOutDate = addDays(checkInDate, STAY_NIGHTS);

  try {
    const response = await getJson({
      engine: "airbnb",
      api_key: process.env.SERPAPI_API_KEY,
      q: city.trim(),
      currency: "USD",
      adults: 1,
      bedrooms: 1,
      check_in_date: formatDate(checkInDate),
      check_out_date: formatDate(checkOutDate)
    })

    console.log(JSON.stringify(response, null, 2));
    // extracted_price is the total for the whole stay, not per night
    const prices = (response.organic_results ?? [])
      .map((listing) => listing.extracted_price)
      .filter((price) => typeof price === 'number');

    if (prices.length === 0) {
      return res.status(404).json({ error: `No priced listings found for ${city.trim()}` });
    }

    const averagePrice = prices.reduce((sum, price) => sum + price, 0) / prices.length;

    // The top results, trimmed to what the listing cards display
    const listings = (response.organic_results ?? []).slice(0, MAX_LISTINGS).map((listing) => ({
      id: listing.listing_id,
      title: listing.title,
      description: listing.description ?? listing.name,
      details: listing.details ?? [],
      badge: listing.badges?.[0] ?? null,
      highlights: listing.highlights ?? [],
      image: listing.thumbnail ?? listing.images?.[0] ?? null,
      link: listing.link,
      rating: listing.rating ?? null,
      reviews: listing.reviews ?? null,
      isNew: Boolean(listing.is_new_listing),
      price: listing.price ?? null,
      oldPrice: listing.old_price ?? null,
      priceQualifier: listing.price_qualifier ?? `for ${STAY_NIGHTS} nights`,
      checkIn: listing.check_in_date ?? formatDate(checkInDate),
      checkOut: listing.check_out_date ?? formatDate(checkOutDate),
    }));

    res.json({
      city: city.trim(),
      checkIn: formatDate(checkInDate),
      checkOut: formatDate(checkOutDate),
      nights: STAY_NIGHTS,
      currency: 'USD',
      averagePrice: Math.round(averagePrice * 100) / 100,
      listingsCount: prices.length,
      listings,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/photos', async (req, res) => {
  const { city } = req.query;

  if (typeof city !== 'string' || !city.trim()) {
    return res.status(400).json({ error: 'A city is required' });
  }

  try {
    const response = await getJson({
      engine: 'google_images_light',
      q: `${city.trim()} travel`,
      api_key: process.env.SERPAPI_API_KEY,
    });

    const photos = (response.images_results ?? []).slice(0, MAX_PHOTOS).map((image) => ({
      url: image.original,
      thumbnail: image.thumbnail,
      title: image.title,
      source: image.source,
      link: image.link,
    }));
    res.json({ photos });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/location', async (req, res) => {
  // IPv4 clients can show up as IPv6-mapped addresses like ::ffff:203.0.113.5
  const ip = req.ip?.replace(/^::ffff:/, '');
  const lookupUrl = isPrivateIp(ip) ? 'https://ipwho.is/' : `https://ipwho.is/${ip}`;

  try {
    const response = await fetch(lookupUrl, { signal: AbortSignal.timeout(3000) });
    const data = await response.json();

    if (!data.success) {
      return res.status(502).json({ error: data.message ?? 'IP lookup failed' });
    }

    res.json({
      lat: data.latitude,
      lng: data.longitude,
      city: data.city,
      country: data.country,
    });
  } catch (error) {
    res.status(502).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
