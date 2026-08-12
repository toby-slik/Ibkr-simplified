import express from "express";

const summary = {
  overview: "Earnings strength and product updates lead the recent headlines.",
  highlights: [
    {
      title: "Earnings remain in focus",
      detail: "One headline reports stronger-than-expected quarterly earnings.",
      tickers: ["AMZN", "GOOGL"],
    },
    {
      title: "Analysts react to a launch",
      detail: "A product launch was followed by a higher analyst price target.",
      tickers: ["MSFT"],
    },
  ],
  watchFor: ["Further company guidance", "Follow-up analyst revisions"],
};

export async function startMockGemini() {
  const app = express();
  app.use(express.json());

  const requests = [];
  let failureStatus = null;

  app.post("*", (req, res) => {
    requests.push({ path: req.path, headers: req.headers, body: req.body });
    if (failureStatus) return res.status(failureStatus).json({ error: "mock Gemini failure" });
    res.json({
      candidates: [
        {
          content: {
            parts: [{ text: JSON.stringify(summary) }],
          },
        },
      ],
    });
  });

  const server = await new Promise((resolve) => {
    const listeningServer = app.listen(0, "127.0.0.1", () => resolve(listeningServer));
  });

  return {
    baseUrl: `http://127.0.0.1:${server.address().port}/v1beta`,
    requests,
    failWithStatus(status) {
      failureStatus = status;
    },
    reset() {
      failureStatus = null;
      requests.length = 0;
    },
    close() {
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
