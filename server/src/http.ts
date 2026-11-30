import type { NextFunction, Request, Response } from 'express';

export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function wrap(
  handler: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): (req: Request, res: Response, next: NextFunction) => void {
  return (req, res, next) => {
    handler(req, res, next).catch(next);
  };
}

function statusFromError(error: unknown): number | null {
  if (!error || typeof error !== 'object') return null;
  const candidate = error as { status?: unknown; statusCode?: unknown };
  const value =
    typeof candidate.status === 'number'
      ? candidate.status
      : typeof candidate.statusCode === 'number'
        ? candidate.statusCode
        : null;
  return value !== null && value >= 400 && value < 600 ? value : null;
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, details: error.details });
    return;
  }
  const message = error instanceof Error ? error.message : 'Unexpected error';
  // body-parser and similar middleware attach a 4xx status to their errors.
  const clientStatus = statusFromError(error);
  if (clientStatus && clientStatus < 500) {
    const isJson = (error as { type?: string }).type === 'entity.parse.failed';
    res.status(clientStatus).json({ error: isJson ? 'Send a valid JSON body.' : 'Bad request.' });
    return;
  }
  if (process.env.NODE_ENV !== 'test') console.error('[api]', error);
  const isDbDown = /ECONNREFUSED|connect/i.test(message);
  res.status(isDbDown ? 503 : 500).json({
    error: isDbDown ? 'Database unavailable. Check DATABASE_URL.' : 'Something went wrong.',
  });
}

/**
 * Small fixed-window rate limiter for sensitive endpoints (sign in, sign up).
 * State is per process, which is enough to blunt password guessing on a single
 * instance or a warm serverless function without adding Redis.
 */
export function rateLimit({ windowMs, max, message }: { windowMs: number; max: number; message: string }) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return (req: Request, res: Response, next: NextFunction): void => {
    if (process.env.NODE_ENV === 'test') return next();
    const now = Date.now();
    if (hits.size > 10_000) {
      for (const [key, entry] of hits) if (entry.resetAt <= now) hits.delete(key);
    }
    const key = `${req.ip ?? 'unknown'}:${req.baseUrl}${req.path}`;
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((entry.resetAt - now) / 1000)));
      res.status(429).json({ error: message });
      return;
    }
    next();
  };
}

/** Baseline security headers for every response. */
export function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  next();
}
