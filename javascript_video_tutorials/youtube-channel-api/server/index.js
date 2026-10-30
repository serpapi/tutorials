import express, { json } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { getJson } from 'serpapi';

dotenv.config();
const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(json());

app.get('/api/hello', (req, res) => {
  res.json({ message: 'Hello from the server' });
});

app.get('/api/search', async (req, res) => {
  const { query } = req.query;

  if (typeof query !== 'string' || !query.trim()) {
    return res.status(400).json({ error: 'A text query is required' });
  }

  try {
    const response = await getJson({
      engine: "youtube_channel",
      channel_id: query.trim(),
      api_key: process.env.SERPAPI_API_KEY
    });
    res.json(response);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/engagement', async (req, res) => {
  const { videoId } = req.query;

  if (typeof videoId !== 'string' || !videoId.trim()) {
    return res.status(400).json({ error: 'A videoId is required' });
  }

  try {
    const videoDetails = await getJson({
      api_key: process.env.SERPAPI_API_KEY,
      engine: "youtube_video",
      v: videoId.trim(),
    });

    // The comment count is only on the first page of comments, so fetch it with the comments token.
    // Videos with comments turned off have no token, so they get no comment count.
    let comments = null;
    if (videoDetails.comments_next_page_token) {
      const commentsPage = await getJson({
        api_key: process.env.SERPAPI_API_KEY,
        engine: "youtube_video",
        v: videoId.trim(),
        next_page_token: videoDetails.comments_next_page_token,
      });
      comments = commentsPage.extracted_comment_count ?? null;
    }

    res.json({
      views: videoDetails.extracted_views ?? null,
      likes: videoDetails.extracted_likes ?? null,
      comments,
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.listen(PORT, () => {
  console.log(`Server listening on http://localhost:${PORT}`);
});
