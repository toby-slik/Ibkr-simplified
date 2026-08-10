import { createApp } from "./app.js";
import { startTickleLoop } from "./ibkr.js";

const PORT = process.env.PORT || 4000;

createApp().listen(PORT, () => {
  console.log(`Backend listening on http://localhost:${PORT}`);
  console.log("Make sure IBKR Client Portal Gateway is running and you're logged in at https://localhost:5000");
  startTickleLoop();
});
