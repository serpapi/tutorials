import dotenv from "dotenv";
import OpenAI from "openai";
dotenv.config();
const serpapiKey = process.env.SERPAPI_API_KEY;
const openAiKey = process.env.OPEN_AI_KEY;

const client = new OpenAI({ apiKey: openAiKey });
const params = new URLSearchParams({
    engine: "extract",
    url: "https://www.ikea.com/us/en/cat/sofas-sectionals-fu003/",
    api_key: serpapiKey,
    no_cache: true,
    output: "md"
})

try {
    const response = await fetch(`https://serpapi.com/search?${params}`)
    if (!response.ok) {
        throw new Error(`Request failed with status ${response.status}: ${await response.text()}`)
    }
    const markdown = await response.text();
    const openAiRes = await client.responses.create({
        model: "gpt-6.2-astra",
        input: `Given the markdown of a website, give me a list of all the product's names: ${markdown}`,
    });

    console.log(openAiRes?.output_text);
} catch (error) {
    console.error("Error fetching product data: ", error)
}
