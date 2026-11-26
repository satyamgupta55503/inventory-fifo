import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { config } from '../config.js';
import { HttpError } from '../errors.js';
import { signToken } from '../middleware/auth.js';

const router = Router();

/** Constant-time string comparison to avoid leaking credential length/content via timing. */
function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

/** POST /api/auth/login  { username, password } -> { token } */
router.post('/login', (req, res, next) => {
  const { username, password } = req.body ?? {};

  const valid =
    typeof username === 'string' &&
    typeof password === 'string' &&
    safeEqual(username, config.auth.username) &&
    safeEqual(password, config.auth.password);

  if (!valid) return next(new HttpError(401, 'Invalid ID or password'));

  return res.json({ token: signToken(username), username });
});

export default router;
