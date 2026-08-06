import express from "express";
import cors from "cors";
import { api } from "./routes/api.js";
import { startTickleLoop } from "./ibkr.js";

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());
app.use("/api", api);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(502).json({ error: err.message });
});

app.listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
  console.log("Make sure IBKR Client Portal Gateway is running and you're logged in at https://localhost:5000");
  startTickleLoop();
});
