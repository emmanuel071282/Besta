import type { NextFunction, Request, Response } from "express";

const PRIVATE_FIELDS = new Set(["costPrice", "cost_price", "vendor"]);

/**
 * Removes cost prices and vendor names from every /api response outside /api/admin, at any depth.
 * Mount on "/api" before the routes, so a new public route is covered too.
 */
export function hideCostPrice(req: Request, res: Response, next: NextFunction) {
  if (req.path.toLowerCase().startsWith("/admin/")) return next();

  const sendJson = res.json.bind(res);
  res.json = (body: any) => {
    if (body === null || typeof body !== "object") return sendJson(body);
    const publicBody = JSON.stringify(body, (key, value) => (PRIVATE_FIELDS.has(key) ? undefined : value));
    return sendJson(JSON.parse(publicBody));
  };
  next();
}
