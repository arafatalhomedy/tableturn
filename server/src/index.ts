import "./config.js";
import "dotenv/config";
import { app } from "./app.js";
import { startSocketServer } from "./socketServer.js";

const PORT = Number(process.env.PORT) || 3000;

const server = app.listen(PORT, "0.0.0.0", () => {
  console.log(`API listening on port ${PORT}`);
});
startSocketServer(server);
