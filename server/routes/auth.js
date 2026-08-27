import express from 'express';
import {
  createAccount,
  login,
  changePassword,
  hasAccount,
  isLoggedIn,
  setSessionCookie,
  clearSessionCookie,
} from '../auth.js';

export const authRouter = express.Router();

/** Lo primero que pregunta la app al arrancar: ¿hay cuenta?, ¿estoy dentro? */
authRouter.get('/state', async (req, res, next) => {
  try {
    res.json({ hasAccount: await hasAccount(), loggedIn: await isLoggedIn(req) });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/setup', async (req, res, next) => {
  try {
    setSessionCookie(res, await createAccount(String(req.body?.password ?? '')));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', async (req, res, next) => {
  try {
    setSessionCookie(res, await login(String(req.body?.password ?? '')));
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

authRouter.post('/password', async (req, res, next) => {
  try {
    const session = await changePassword(String(req.body?.current ?? ''), String(req.body?.next ?? ''));
    setSessionCookie(res, session);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});
