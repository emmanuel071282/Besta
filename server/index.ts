import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import { db } from "./db";
import { sql } from "drizzle-orm";
import path from "path";
import { UPLOADS_DIR } from "./image-processor";
import { hideCostPrice } from "./hide-cost-price";

const app = express();
app.disable("x-powered-by");
// One address for the shop: www and non-www would otherwise keep separate bags and sign-ins.
app.use((req, res, next) => {
  if (req.method === "GET" && req.headers.host === "www.bestafashion.in" && !req.path.startsWith("/api")) {
    return res.redirect(301, `https://bestafashion.in${req.originalUrl}`);
  }
  next();
});
app.use((_req, res, next) => {
  res.setHeader("Strict-Transport-Security", "max-age=31536000");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  next();
});
const httpServer = createServer(app);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

declare module "express-session" {
  interface SessionData {
    userId?: number;
  }
}

app.use(
  express.json({
    limit: "20mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false, limit: "20mb" }));

app.use(
  "/uploads",
  express.static(UPLOADS_DIR, {
    maxAge: "30d",
    immutable: true,
    fallthrough: false,
  }),
);

// Trust proxy so secure cookies work behind Replit/reverse proxy
app.set("trust proxy", 1);

const PgStore = connectPgSimple(session);

// Ensure the session table exists before the store tries to use it.
// connect-pg-simple's createTableIfMissing reads a local table.sql file
// which isn't available in the production bundle, so we create it ourselves.
db.execute(sql`
  CREATE TABLE IF NOT EXISTS "session" (
    "sid" varchar NOT NULL PRIMARY KEY,
    "sess" json NOT NULL,
    "expire" timestamp(6) NOT NULL
  )
`).then(() => db.execute(sql`
  CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire")
`)).catch((err) => console.error("Session table init error:", err));

app.use(
  session({
    store: new PgStore({
      conString: process.env.DATABASE_URL,
    }),
    secret: process.env.SESSION_SECRET || "besta-dev-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      maxAge: 30 * 24 * 60 * 60 * 1000,
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
    },
  }),
);

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      // Bodies are never logged: they hold customer names, addresses and phone numbers.
      log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
    }
  });

  next();
});

app.use("/api", hideCostPrice);

(async () => {
  await db.execute(sql`
    ALTER TABLE inventory ADD COLUMN IF NOT EXISTS size TEXT NOT NULL DEFAULT ''
  `).catch((err) => console.error("inventory.size migration error:", err));

  await db.execute(sql`
    ALTER TABLE products ADD COLUMN IF NOT EXISTS size_barcodes JSONB NOT NULL DEFAULT '{}'::jsonb
  `).catch((err) => console.error("products.size_barcodes migration error:", err));

  await db.execute(sql`
    ALTER TABLE products ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW()
  `).catch((err) => console.error("products.created_at migration error:", err));

  await db.execute(sql`
    ALTER TABLE products ADD COLUMN IF NOT EXISTS vendor TEXT NOT NULL DEFAULT ''
  `).catch((err) => console.error("products.vendor migration error:", err));

  await db.execute(sql`
    ALTER TABLE inventory ADD COLUMN IF NOT EXISTS inward_at TIMESTAMP NOT NULL DEFAULT NOW()
  `).catch((err) => console.error("inventory.inward_at migration error:", err));

  await db.execute(sql`
    ALTER TABLE users ADD COLUMN IF NOT EXISTS gender TEXT NOT NULL DEFAULT ''
  `).catch((err) => console.error("users.gender migration error:", err));

  // Delivery fee / slot stored on each paid order (already present in existing
  // databases; kept here so a fresh database gets them too).
  await db.execute(sql`
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_slot TEXT NOT NULL DEFAULT 'standard'
  `).catch((err) => console.error("orders.delivery_slot migration error:", err));

  await db.execute(sql`
    ALTER TABLE orders ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC NOT NULL DEFAULT '0'
  `).catch((err) => console.error("orders.delivery_fee migration error:", err));

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS delivery_zones (
      id SERIAL PRIMARY KEY,
      pincode TEXT NOT NULL UNIQUE,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      delivery_days INTEGER NOT NULL DEFAULT 5,
      delivery_fee INTEGER NOT NULL DEFAULT 7900,
      express_fee INTEGER,
      is_serviceable BOOLEAN NOT NULL DEFAULT TRUE
    )
  `).catch((err) => console.error("delivery_zones migration error:", err));

  // The live database already has this table from an earlier version, but
  // without the link that removes a profile together with its customer.
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS user_size_profiles (
      id SERIAL PRIMARY KEY,
      user_id INTEGER NOT NULL UNIQUE,
      gender TEXT,
      height_cm NUMERIC,
      weight_kg NUMERIC,
      chest_cm NUMERIC,
      waist_cm NUMERIC,
      hip_cm NUMERIC,
      shoe_size TEXT,
      preferred_fit TEXT,
      updated_at TIMESTAMP NOT NULL DEFAULT NOW()
    )
  `).then(() => db.execute(sql`
    DO $$ BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conrelid = 'user_size_profiles'::regclass AND contype = 'f'
      ) THEN
        ALTER TABLE user_size_profiles ADD CONSTRAINT user_size_profiles_user_id_users_id_fk
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
      END IF;
    END $$
  `)).catch((err) => console.error("user_size_profiles migration error:", err));

  // Payment integrity: prevent a single Razorpay payment from being replayed
  // to mint multiple orders. Partial unique index ignores legacy/null rows.
  await db.execute(sql`
    CREATE UNIQUE INDEX IF NOT EXISTS "UQ_orders_razorpay_payment_id"
    ON orders (razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL
  `).catch((err) => console.error("orders.razorpay_payment_id unique index migration error:", err));

  // Clean up orphan inventory rows that reference products no longer in DB.
  // Safe to run on every boot — only deletes rows with no matching product.
  try {
    const r = await db.execute(sql`
      DELETE FROM inventory WHERE product_id NOT IN (SELECT id FROM products) RETURNING id
    `);
    const n = ((r as any).rows ?? (r as any) ?? []).length;
    if (n > 0) log(`Cleaned up ${n} orphan inventory rows`);
  } catch (err) {
    console.error("orphan-inventory cleanup error:", err);
  }

  // Move base64 photos out of the products table (they made /api/products megabytes big).
  try {
    const { migrateInlineProductImages } = await import("./inline-images");
    await migrateInlineProductImages(log);
  } catch (err) {
    console.error("inline image migration error:", err);
  }

  // Self-heal stale /uploads/* image URLs: when a product points to a file that
  // no longer exists on disk (e.g. it was re-uploaded with a new timestamp),
  // remap to the current file with the same slug prefix.
  try {
    const fsMod = await import("fs");
    const pathMod = await import("path");
    if (fsMod.existsSync(UPLOADS_DIR)) {
      const files = fsMod.readdirSync(UPLOADS_DIR);
      const prefixMap: Record<string, string> = {};
      for (const f of files) {
        if (f.includes("_original")) continue;
        const m = f.match(/^(.+?)-\d{13}-[a-z0-9]+\.(webp|jpg|jpeg|png)$/i);
        if (m && !prefixMap[m[1]]) {
          // prefer .webp if available
          const webp = files.find((x) => x.startsWith(m[1] + "-") && x.endsWith(".webp") && !x.includes("_original"));
          prefixMap[m[1]] = webp || f;
        }
      }
      const rows = await db.execute(sql`SELECT id, image_url FROM products WHERE image_url LIKE '/uploads/%'`);
      let remapped = 0;
      for (const row of (rows as any).rows ?? []) {
        const url: string = row.image_url;
        const fn = url.replace("/uploads/", "");
        const fullPath = pathMod.join(UPLOADS_DIR, fn);
        if (fsMod.existsSync(fullPath)) continue;
        const slugMatch = fn.match(/^(.+?)-\d{13}-[a-z0-9]+\.(webp|jpg|jpeg|png)$/i);
        if (slugMatch && prefixMap[slugMatch[1]]) {
          const newUrl = "/uploads/" + prefixMap[slugMatch[1]];
          await db.execute(sql`UPDATE products SET image_url = ${newUrl} WHERE id = ${row.id}`);
          remapped++;
        }
      }
      if (remapped > 0) log(`Remapped ${remapped} stale product image URLs`);
    }
  } catch (err) {
    console.error("image URL self-heal error:", err);
  }

  // Create supporting tables. Wrapped so a transient DB outage during startup
  // (e.g. the Postgres endpoint being temporarily unavailable) can NEVER crash
  // the process before it binds the port — otherwise the deployment health
  // check gets no response and the whole app falls into a crash loop. These are
  // idempotent (CREATE TABLE IF NOT EXISTS) and re-run safely on the next boot.
  try {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS otp_verifications (
        id SERIAL PRIMARY KEY,
        mobile TEXT NOT NULL,
        otp TEXT NOT NULL,
        type TEXT NOT NULL,
        verified BOOLEAN NOT NULL DEFAULT false,
        expires_at TIMESTAMP NOT NULL
      )
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS stylist_conversations (
        id SERIAL PRIMARY KEY,
        mobile TEXT NOT NULL,
        role TEXT NOT NULL,
        message TEXT NOT NULL,
        product_ids TEXT,
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS support_requests (
        id SERIAL PRIMARY KEY,
        ticket_number TEXT NOT NULL,
        mobile TEXT NOT NULL,
        type TEXT NOT NULL,
        order_number TEXT NOT NULL,
        item_description TEXT NOT NULL,
        reason TEXT NOT NULL,
        extra_details TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TIMESTAMP NOT NULL DEFAULT NOW()
      )
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS wishlists (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, product_id)
      )
    `);

    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS reviews (
        id SERIAL PRIMARY KEY,
        user_id INTEGER NOT NULL,
        product_id INTEGER NOT NULL,
        rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NOT NULL DEFAULT '',
        created_at TIMESTAMP NOT NULL DEFAULT NOW(),
        UNIQUE(user_id, product_id)
      )
    `);
  } catch (err) {
    console.error("supporting-tables migration error:", err);
  }

  try {
    await registerRoutes(httpServer, app);
  } catch (err) {
    console.error("registerRoutes error:", err);
  }

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  // Guard frontend serving so a missing build dir (or a vite startup hiccup in
  // dev) can never prevent the server from binding the port below. Binding the
  // port is what lets the deployment health check pass.
  try {
    if (process.env.NODE_ENV === "production") {
      serveStatic(app);
    } else {
      const { setupVite } = await import("./vite");
      await setupVite(httpServer, app);
    }
  } catch (err) {
    console.error("frontend serving setup error:", err);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
      // Idempotent catalogue seed: runs after the port is bound and never throws,
      // so it can't affect startup or health checks.
      void runWinterHoodiesSeed();
    },
  );
})();

async function runWinterHoodiesSeed() {
  let client: import("pg").PoolClient | undefined;
  try {
    const { pool } = await import("./db");
    const { storage } = await import("./storage");
    const { seedWinterHoodies } = await import("./winter-hoodies-seed");
    client = await pool.connect();
    // Only one instance seeds at a time (autoscale may start several).
    const lock = await client.query("SELECT pg_try_advisory_lock(hashtext('seed:winter-hoodies')) AS ok");
    if (!lock.rows[0]?.ok) {
      log("Winter hoodies seed: another instance is seeding, skipped");
      return;
    }
    try {
      const fs = await import("fs");
      // Photos ship as static files: client/public in the workspace, dist/public in a build.
      const photoDirs = ["dist/public/products/winter", "client/public/products/winter"].map((d) => path.resolve(process.cwd(), d));
      const hasPhoto = (slug: string) => photoDirs.some((d) => fs.existsSync(path.join(d, `${slug}.jpg`)));
      const { created, skipped, waitingForPhoto } = await seedWinterHoodies(storage, hasPhoto);
      log(`Winter hoodies seed: created ${created}, already present ${skipped}${waitingForPhoto ? `, waiting for photo ${waitingForPhoto}` : ""}`);
    } finally {
      await client.query("SELECT pg_advisory_unlock(hashtext('seed:winter-hoodies'))");
    }
  } catch (err) {
    console.error("Winter hoodies seed error:", err);
  } finally {
    client?.release();
  }
}
