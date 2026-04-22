import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import axios from "axios";
import cors from "cors";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(cors());
  app.use(express.json());

  // API Route for Instagram video extraction
  app.post("/api/extract", async (req, res) => {
    const { url } = req.body;

    if (!url || !url.includes("instagram.com")) {
      return res.status(400).json({ error: "Please provide a valid Instagram URL." });
    }

    try {
      // Clean the URL
      const cleanUrl = url.split("?")[0];
      
      // We try to fetch the page content
      // Note: Instagram often blocks simple requests. 
      // Using specific headers to mimic a crawler or mobile browser.
      const response = await axios.get(cleanUrl, {
        headers: {
          "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 14_8 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/14.1.2 Mobile/15E148 Safari/604.1",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
          "Accept-Language": "en-US,en;q=0.5",
        },
        timeout: 10000
      });

      const html = response.data;

      // Logic to find video URL in HTML
      // We look for og:video, then for video_url in scripts
      let videoUrl = "";
      
      // Method 1: Open Graph tags
      const ogMatch = html.match(/<meta property="og:video" content="([^"]+)"/);
      if (ogMatch && ogMatch[1]) {
        videoUrl = ogMatch[1].replace(/&amp;/g, "&");
      }

      // Method 2: Search in JSON data in script tags (common for Instagram)
      if (!videoUrl) {
        const jsonMatch = html.match(/"video_url":"([^"]+)"/);
        if (jsonMatch && jsonMatch[1]) {
           videoUrl = jsonMatch[1].replace(/\\u0026/g, "&");
        }
      }

      // Method 3: Another common pattern
      if (!videoUrl) {
         const scriptData = html.match(/<script[^>]*>([\s\S]*?)<\/script>/g);
         if (scriptData) {
            for (const script of scriptData) {
               const vMatch = script.match(/"video_url":"([^"]+)"/);
               if (vMatch && vMatch[1]) {
                  videoUrl = vMatch[1].replace(/\\u0026/g, "&");
                  break;
               }
            }
         }
      }

      if (!videoUrl) {
        // Many public reels can be fetched via __a=1 but often require cookies now
        // If we still can't find it, it might be private or blocked
        throw new Error("Could not find video. Make sure the post is public.");
      }

      // Get thumbnail if possible
      let thumbnailUrl = "";
      const thumbMatch = html.match(/<meta property="og:image" content="([^"]+)"/);
      if (thumbMatch && thumbMatch[1]) {
        thumbnailUrl = thumbMatch[1].replace(/&amp;/g, "&");
      }

      res.json({
        videoUrl,
        thumbnailUrl,
        title: "Instagram Video"
      });

    } catch (error: any) {
      console.error("Extraction error:", error.message);
      res.status(500).json({ error: error.message || "Failed to extract video. Please check the URL and try again." });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
