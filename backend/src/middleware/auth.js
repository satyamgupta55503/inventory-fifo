/**
 * Token based authentication middleware.
 * EventSource cannot send custom headers, so the stream endpoint also accepts `?token=`.
 */
import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { HttpError } from '../errors.js';

export function signToken(username) {
  return jwt.sign({ sub: username }, config.auth.jwtSecret, {
    expiresIn: config.auth.jwtExpiresIn,
  });
}

export function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const bearer = header.startsWith('Bearer ') ? header.slice(7) : null;
  const token = bearer || req.query.token;

  if (!token) return next(new HttpError(401, 'Authentication required'));

  try {
    req.user = jwt.verify(token, config.auth.jwtSecret);
    return next();
  } catch {
    return next(new HttpError(401, 'Invalid or expired token'));
  }
}
