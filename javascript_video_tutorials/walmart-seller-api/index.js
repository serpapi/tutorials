import OpenAI from 'openai';
import dotenv from "dotenv";
import { writeMcpResults } from "./writeMcpResults.js";
dotenv.config();
const client = new OpenAI()

const sellerId = process.argv[2] || "101178308";
console.log(`Fetching products for seller ${sellerId}`);
const message = `Fetch products sold by Walmart seller ID ${sellerId}. From their catalogue, give me a list of 3-5 dresses I can wear for casual daytime activities.`
const response = await client.responses.create({
    model: "gpt-6.2-astra",
    instructions: `When calling SerpApi, use the Walmart Seller API and set output to "md" to retrieve output in markdown.` +
        `Respond with only the list of gift ideas, with no intro or closing text. Ensure product is in stock.` +
        `Use plain text and this exact format for each product, with a blank line between products:
            [Name of product]: [Price]
            Link: [Link to product]`,
    tools: [
        {
            type: "mcp",
            server_label: "serpapi",
            server_description: "Web search via SerpApi",
            server_url: `https://mcp.serpapi.com/${process.env.SERPAPI_API_KEY}/mcp`,
            require_approval: "never",
        },
    ],
    input: message,
});
const mcpCalls = response.output.filter((item) => item.type === "mcp_call");
writeMcpResults(mcpCalls);
console.log(response?.output_text)