import express, { type Express } from "express";
import fs from "fs";
import path from "path";

export function serveStatic(app: Express) {
  const distPath = path.resolve(__dirname, "public");
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  // Vite gives built JS/CSS hashed names, so they can be cached for a year.
  app.use(
    "/assets",
    express.static(path.join(distPath, "assets"), { maxAge: "1y", immutable: true, fallthrough: true }),
  );
  // Product photos and icons change rarely: cache for a week.
  app.use(
    express.static(distPath, {
      maxAge: "7d",
      setHeaders: (res, filePath) => {
        // index.html must always be fresh so new deploys show up straight away.
        if (filePath.endsWith(".html")) res.setHeader("Cache-Control", "no-cache");
      },
    }),
  );

  // fall through to index.html if the file doesn't exist
  app.use("/{*path}", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
