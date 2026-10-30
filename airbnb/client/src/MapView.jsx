import { useEffect, useState } from "react";
import {
  APIProvider,
  GestureHandling,
  Map3D,
  MapMode,
  Marker3D,
  useMapsLibrary,
} from "@vis.gl/react-google-maps";
import CityModal from "./CityModal";
// ?inline embeds the PNG as a data URL; 3D markers render their SVG as an image, and SVG
// images can't load external files
import flagImage from "./assets/flag.png?inline";

const API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
// Camera looking straight down from far enough away to see the whole globe
const GLOBE_CENTER = { lat: 20, lng: 0, altitude: 0 };
const GLOBE_RANGE = 25_000_000; // metres from the camera to the center
// How far up the camera starts when centred on the user's location
const USER_LOCATION_RANGE = 2_000_000;

// Regions of the 256×256 flag.png, in its own pixels: the pole (with the cloth's left edge)
// and the rest of the cloth, which gets stretched to fit the label
const IMAGE_SIZE = 256;
const POLE_CROP = { x: 49, y: 16, width: 18, height: 224 };
const POLE_CENTER_X = 8.75; // from the left of POLE_CROP
const CLOTH_CROP = { x: 67, y: 30, width: 146, height: 124 };
const CLOTH_MIDDLE_Y = 91;
// Displayed cloth height in px; the pole, label text and padding all scale with it
const CLOTH_HEIGHT = 60;
const SCALE = CLOTH_HEIGHT / CLOTH_CROP.height;
const FLAG_FONT = `600 ${Math.round(CLOTH_HEIGHT * 0.4)}px system-ui, -apple-system, sans-serif`;
const FLAG_PADDING_X = Math.round(CLOTH_HEIGHT * 0.25);

let measureContext;
// The flag is an SVG image, so it can't size itself to its text; measure the text instead
function measureText(text) {
  measureContext ??= document.createElement("canvas").getContext("2d");
  measureContext.font = FLAG_FONT;
  return Math.ceil(measureContext.measureText(text).width);
}

// One region of flag.png, drawn into the given box (stretched if the box's shape differs)
function ImageCrop({ crop, x, y, width, height }) {
  return (
    <svg
      x={x}
      y={y}
      width={width}
      height={height}
      viewBox={`${crop.x} ${crop.y} ${crop.width} ${crop.height}`}
      preserveAspectRatio="none"
    >
      <image href={flagImage} width={IMAGE_SIZE} height={IMAGE_SIZE} />
    </svg>
  );
}

// 3D markers only accept <img> or <svg> content and are centred on their position, so the
// pole sits in the middle of the canvas, with empty space on its left to balance the cloth
function FlagIcon({ label }) {
  const poleWidth = POLE_CROP.width * SCALE;
  const clothWidth = Math.max(
    measureText(label) + FLAG_PADDING_X * 2,
    CLOTH_CROP.width * SCALE,
  );
  const halfWidth = Math.max(POLE_CENTER_X * SCALE, poleWidth - POLE_CENTER_X * SCALE + clothWidth);
  const width = Math.ceil(halfWidth * 2);
  const height = Math.ceil(POLE_CROP.height * SCALE);
  const poleX = width / 2 - POLE_CENTER_X * SCALE;
  // Overlap by half a pixel so no hairline shows where the two crops meet
  const clothX = poleX + poleWidth - 0.5;

  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={width} height={height}>
      <ImageCrop crop={POLE_CROP} x={poleX} y={0} width={poleWidth} height={height} />
      <ImageCrop
        crop={CLOTH_CROP}
        x={clothX}
        y={(CLOTH_CROP.y - POLE_CROP.y) * SCALE}
        width={clothWidth}
        height={CLOTH_CROP.height * SCALE}
      />
      <text
        x={clothX + FLAG_PADDING_X}
        y={(CLOTH_MIDDLE_Y - POLE_CROP.y) * SCALE}
        dominantBaseline="central"
        fill="#222"
        style={{ font: FLAG_FONT }}
      >
        {label}
      </text>
    </svg>
  );
}

// Most places list the city as "locality"; UK towns use "postal_town" instead
function findCity(results) {
  for (const type of ["locality", "postal_town"]) {
    for (const result of results) {
      const component = result.address_components.find((c) =>
        c.types.includes(type),
      );
      if (component) {
        // The result that *is* the city has its full address (e.g. "Paris, France"),
        // which makes a less ambiguous photo search than the bare name
        const cityResult = results.find((r) => r.types.includes(type));
        return {
          name: component.long_name,
          query: cityResult?.formatted_address ?? component.long_name,
        };
      }
    }
  }
  return null;
}

// Ask our server where the user is, based on their IP address
async function fetchUserCamera() {
  try {
    const res = await fetch("/api/location", { signal: AbortSignal.timeout(4000) });
    if (!res.ok) throw new Error((await res.json()).error);
    const { lat, lng } = await res.json();
    return { center: { lat, lng, altitude: 0 }, range: USER_LOCATION_RANGE };
  } catch (error) {
    console.warn("Could not find the user's location, showing the whole globe", error);
    return { center: GLOBE_CENTER, range: GLOBE_RANGE };
  }
}

function WorldMap({ destinations }) {
  const geocodingLibrary = useMapsLibrary("geocoding");
  const [markers, setMarkers] = useState([]);
  const [selectedCity, setSelectedCity] = useState(null);
  const [initialCamera, setInitialCamera] = useState(null);

  // The map's starting position can only be set once, so wait for the location first
  useEffect(() => {
    fetchUserCamera().then(setInitialCamera);
  }, []);

  // Look up coordinates for each destination name
  useEffect(() => {
    if (!geocodingLibrary || destinations.length === 0) return;

    let cancelled = false;
    const geocoder = new geocodingLibrary.Geocoder();

    Promise.all(
      destinations.map(async (name) => {
        try {
          const { results } = await geocoder.geocode({ address: name });
          return { name, position: results[0].geometry.location.toJSON() };
        } catch (error) {
          console.error(`Could not find ${name} on the map`, error.code ?? error);
          return null;
        }
      }),
    ).then((found) => {
      if (!cancelled) setMarkers(found.filter(Boolean));
    });

    return () => {
      cancelled = true;
    };
  }, [geocodingLibrary, destinations]);

  async function handleClick(event) {
    // 3D clicks report a position with altitude; the geocoder only needs lat/lng
    const position = event.detail.position;
    if (!geocodingLibrary || !position) return;
    const latLng = { lat: position.lat, lng: position.lng };

    try {
      const geocoder = new geocodingLibrary.Geocoder();
      const { results } = await geocoder.geocode({ location: latLng });
      const city = findCity(results);
      if (city) setSelectedCity(city);
      else console.log("No city found here");
    } catch (error) {
      // Clicks on open ocean come back as ZERO_RESULTS
      console.log("No city found here", error.code ?? error);
    }
  }

  if (!initialCamera) {
    return <div className="map" />;
  }

  return (
    <>
      <Map3D
        className="map"
        mode={MapMode.HYBRID}
        defaultCenter={initialCamera.center}
        defaultRange={initialCamera.range}
        defaultTilt={0}
        gestureHandling={GestureHandling.GREEDY}
        onClick={handleClick}
      >
        {markers.map((marker) => (
          <Marker3D
            key={marker.name}
            position={marker.position}
            title={marker.name}
            onClick={(event) => {
              // Stop the map's own click handler from also looking up this spot
              event.stopPropagation();
              setSelectedCity({ name: marker.name, query: marker.name });
            }}
          >
            <FlagIcon label={marker.name} />
          </Marker3D>
        ))}
      </Map3D>
      {selectedCity && (
        <CityModal
          key={selectedCity.query}
          city={selectedCity}
          onClose={() => setSelectedCity(null)}
        />
      )}
    </>
  );
}

function MapView({ destinations }) {
  if (!API_KEY) {
    return (
      <div className="map map-missing-key">
        Add VITE_GOOGLE_MAPS_API_KEY to client/.env.local to show the map.
      </div>
    );
  }

  return (
    <APIProvider apiKey={API_KEY}>
      <WorldMap destinations={destinations} />
    </APIProvider>
  );
}

export default MapView;
