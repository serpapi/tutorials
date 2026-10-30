import dotenv from "dotenv";
import { writeFile } from "fs/promises";
dotenv.config();
const apiKey = process.env.SERPAPI_API_KEY;

const params = new URLSearchParams({
    engine: "extract",
    url: "https://www.berkshirehathaway.com/",
    output: "html",
    api_key: apiKey
})

try {
    const response = await fetch(`https://serpapi.com/search.json?${params}`)
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}: ${await response.text()}`)
    }
    const isJson = response.headers.get("content-type")?.includes("json")
    const fileName = isJson ? "response.json" : "response.txt"
    const data = isJson
        ? JSON.stringify(await response.json(), null, 2)
        : await response.text()
    await writeFile(fileName, data)
    console.log(`Data fetched successfully, saved to ${fileName}`)
} catch (error) {
    console.error("Error fetching product data: ", error)
}
