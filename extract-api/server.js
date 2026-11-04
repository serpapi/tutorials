import dotenv from "dotenv";
import * as cheerio from "cheerio";
dotenv.config();
const apiKey = process.env.SERPAPI_API_KEY;

const params = new URLSearchParams({
    engine: "extract",
    url: "https://www.ikea.com/us/en/cat/sofas-sectionals-fu003/",
    api_key: apiKey,
    output: "html"
})

try {
    const response = await fetch(`https://serpapi.com/search?${params}`)
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}: ${await response.text()}`)
    }
    const products = [];
    const $ = cheerio.load(await response.text())
    const names = $("span.plp-price-module__product-name")
    const prices = $("span.plp-price__integer")
    names.each((i, el) => {
        products.push({
            name: $(el).text().trim(),
            price: prices.eq(i).text().trim()
        })
    })
    console.log(products)
} catch (error) {
    console.error("Error fetching product data: ", error)
}
