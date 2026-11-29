import bcrypt from 'bcryptjs';

const COST = 12; // sama dengan seeder

export const hashPassword = (plain) => bcrypt.hash(plain, COST);

// Hash "umpan" untuk user yang tidak ada: tetap menjalankan bcrypt.compare supaya waktu respons
// login tidak membocorkan apakah email terdaftar. Dibuat sekali, malas.
let dummyHash;
export async function verifyPassword(plain, hash) {
  if (!hash) {
    dummyHash ??= await bcrypt.hash('dummy-password-untuk-waktu-konstan', COST);
    await bcrypt.compare(plain, dummyHash);
    return false;
  }
  return bcrypt.compare(plain, hash);
}
