import { changePasswordSchema, loginSchema } from '../schemas/auth.schema.js';
import { authService } from '../services/auth.service.js';
import { clearAuthCookies, REFRESH_COOKIE, setAuthCookies } from '../utils/auth-cookies.js';
import { parseWith } from '../utils/validate.js';

const ok = (res, data = null) => res.json({ success: true, data });

export const authController = {
  async login(req, res) {
    const env = req.app.locals.env;
    const input = parseWith(loginSchema, req.body);
    const { user, tokens } = await authService.login(input, env.jwt);
    setAuthCookies(res, env, tokens);
    ok(res, { user });
  },

  async refresh(req, res) {
    const env = req.app.locals.env;
    try {
      const { user, tokens } = await authService.refresh(req.cookies?.[REFRESH_COOKIE], env.jwt);
      setAuthCookies(res, env, tokens);
      ok(res, { user });
    } catch (err) {
      clearAuthCookies(res, env); // refresh gagal -> bersihkan cookie basi
      throw err;
    }
  },

  async logout(req, res) {
    await authService.logout(req.cookies?.[REFRESH_COOKIE]);
    clearAuthCookies(res, req.app.locals.env);
    ok(res);
  },

  async me(req, res) {
    ok(res, { user: await authService.me(req.user.id) });
  },

  async changePassword(req, res) {
    const input = parseWith(changePasswordSchema, req.body);
    await authService.changePassword(req.user.id, input);
    clearAuthCookies(res, req.app.locals.env); // semua sesi berakhir (Q51); login ulang
    ok(res);
  },
};
