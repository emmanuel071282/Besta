import express, { type Express } from "express";
import fs from "fs";
import path from "path";

const APP_PATHS =
  /^\/($|(category|product|orders)\/[^/]+\/?$|admin(\/|$)|account\/size-profile\/?$|(wishlist|checkout|exchange-policy|privacy|contact|shipping-policy|terms|delete-account|login|register|account|orders|visual-search|store-locator)\/?$)/;

/** Pages listed in client/src/App.tsx. Add new pages here too. */
export function isAppPath(pathname: string): boolean {
  return APP_PATHS.test(pathname);
}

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

  // Unknown API addresses must fail clearly, not return the web page.
  app.use("/api", (_req, res) => {
    res.status(404).json({ message: "Not found" });
  });

  // fall through to index.html if the file doesn't exist
  app.use("/{*path}", (req, res) => {
    // The app still shows its own "not found" page, but search engines need the 404 status.
    if (!isAppPath(req.originalUrl.split("?")[0])) res.status(404);
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
