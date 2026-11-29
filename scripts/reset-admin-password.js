// BE-2b: reset password admin dari terminal (Q2: tanpa "lupa password" via email).
//
// Pemakaian (di server/lokal, .env termuat lewat npm script):
//   npm run admin:reset-password                       # prompt tersembunyi (ketik 2x)
//   ADMIN_NEW_PASSWORD='...' npm run admin:reset-password   # non-interaktif (mis. dari secret manager)
//   npm run admin:reset-password -- --email admin@domain.com  # bila ada lebih dari satu akun
//
// Password tidak pernah dicetak/di-log. Semua refresh token user dicabut (sesi lama berakhir).
// Sengaja TIDAK dibungkus assert-local-db: skrip ini juga dipakai di server production.
import { disconnectPrisma } from '../src/config/prisma.js';
import { newPasswordSchema } from '../src/schemas/auth.schema.js';
import { authService } from '../src/services/auth.service.js';
import { userRepository } from '../src/repositories/user.repository.js';

// Baca baris dari TTY tanpa echo. Enter = selesai, Backspace = hapus, Ctrl+C = batal.
function promptHidden(label) {
  return new Promise((resolve, reject) => {
    const { stdin, stdout } = process;
    if (!stdin.isTTY) {
      reject(new Error('Bukan terminal interaktif. Set ADMIN_NEW_PASSWORD untuk mode non-interaktif.'));
      return;
    }
    stdout.write(label);
    let value = '';
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');
    const finish = (fn, arg) => {
      stdin.setRawMode(false);
      stdin.pause();
      stdin.removeListener('data', onData);
      stdout.write('\n');
      fn(arg);
    };
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n') return finish(resolve, value);
        if (ch === '\u0003') return finish(reject, new Error('Dibatalkan.'));
        if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
        else if (ch >= ' ') value += ch;
      }
    };
    stdin.on('data', onData);
  });
}

async function readPassword() {
  if (process.env.ADMIN_NEW_PASSWORD) return process.env.ADMIN_NEW_PASSWORD;
  const first = await promptHidden('Password baru: ');
  const second = await promptHidden('Ulangi password baru: ');
  if (first !== second) throw new Error('Kedua password tidak sama.');
  return first;
}

async function pickUser() {
  const i = process.argv.indexOf('--email');
  if (i !== -1) {
    const user = await userRepository.findByEmail(String(process.argv[i + 1] ?? '').trim().toLowerCase());
    if (!user) throw new Error('User dengan email itu tidak ditemukan.');
    return user;
  }
  const admins = await userRepository.findAdmins();
  if (admins.length === 0) throw new Error('Belum ada user admin (jalankan seeder dulu).');
  if (admins.length > 1) throw new Error('Ada lebih dari satu admin; tentukan dengan --email.');
  return admins[0];
}

try {
  const user = await pickUser();
  const password = await readPassword();
  const parsed = newPasswordSchema.safeParse(password);
  if (!parsed.success) throw new Error(`Password ditolak: ${parsed.error.issues.map((x) => x.message).join('; ')}`);
  await authService.setPassword(user.id, parsed.data);
  console.log(`Password admin (${user.email}) diganti. Semua sesi login lama dicabut.`);
} catch (err) {
  console.error(`Gagal: ${err.message}`);
  process.exitCode = 1;
} finally {
  await disconnectPrisma();
}
