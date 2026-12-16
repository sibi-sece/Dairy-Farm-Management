import "dotenv/config";
import app from "./src/app.js";
import {
  connectToDatabase,
  disconnectFromDatabase,
} from "./src/config/database.js";

const port = Number(process.env.PORT ?? 3000);

async function startServer() {
  const mongoUri = process.env.MONGODB_URI?.trim();

  if (!mongoUri) {
    throw new Error(
      "MONGODB_URI is missing. Create backend/.env from .env.example and set your MongoDB Atlas connection string.",
    );
  }

  await connectToDatabase(mongoUri);

  const server = app.listen(port, () => {
    console.log(`Server running at http://localhost:${port}.`);
  });

  const shutdown = async (signal) => {
    console.log(`${signal} received. Shutting down gracefully.`);

    server.close(async () => {
      await disconnectFromDatabase();
      process.exit(0);
    });
  };

  process.once("SIGINT", () => shutdown("SIGINT"));
  process.once("SIGTERM", () => shutdown("SIGTERM"));
}

startServer().catch((error) => {
  console.error("Server startup failed.", error);
  process.exit(1);
});
