import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

dotenv.config();

const app = express();
const PORT = 3000;

app.use(express.json());

// API chat proxy endpoint
app.post(["/api/chat", "/api/chat.php"], async (req, res) => {
  const { messages } = req.body;
  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: "messages array is required" });
  }

  const url = "https://ollama.com/api/chat";

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${process.env.OLLAMA_API_KEY}`
      },
      body: JSON.stringify({
        model: "minimax-m3",
        messages: messages,
        stream: true
      })
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error("API error:", errText);
      return res.status(response.status).send(errText);
    }

    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.setHeader("Transfer-Encoding", "chunked");

    const body = response.body;
    if (!body) {
      return res.end();
    }

    // Node's native fetch body is a ReadableStream
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed) continue;

        try {
          const json = JSON.parse(trimmed);
          const content = json.message?.content || "";
          if (content) {
            res.write(content);
          }
          if (json.done === true) {
            break;
          }
        } catch (e) {
          // Ignore incomplete/invalid JSON line
        }
      }
    }

    // Flush any leftover buffer
    const trimmedBuffer = buffer.trim();
    if (trimmedBuffer) {
      try {
        const json = JSON.parse(trimmedBuffer);
        const content = json.message?.content || "";
        if (content) {
          res.write(content);
        }
      } catch (e) {
        // Ignore
      }
    }

    res.end();
  } catch (error: any) {
    console.error("Server fetch error:", error);
    res.status(500).send("Internal Server Error: " + error.message);
  }
});

async function startServer() {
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
