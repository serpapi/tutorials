import { useEffect, useState } from "react";
import MapView from "./MapView";
import "./App.css";

const DESTINATION_COUNT = 5;

// Partial Fisher-Yates shuffle: picks `count` distinct items, each equally likely
function pickRandom(items, count) {
  const pool = [...items];
  for (let i = 0; i < count && i < pool.length; i++) {
    const j = i + Math.floor(Math.random() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

function App() {
  const [destinations, setDestinations] = useState([]);

  useEffect(() => {
    fetch("/destinations.json")
      .then((res) => res.json())
      .then((data) => setDestinations(pickRandom(data, DESTINATION_COUNT)))
      .catch(() => console.error("Could not load destinations.json"));
  }, []);

  return (
    <>
      <MapView destinations={destinations} />
    </>
  );
}

export default App;
