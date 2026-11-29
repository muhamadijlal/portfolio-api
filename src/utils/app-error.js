// Error aplikasi: status HTTP + kode mesin + pesan + detail per-field (opsional).
export class AppError extends Error {
  constructor(status, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }

  static badRequest(message = 'Permintaan tidak valid', details) {
    return new AppError(400, 'BAD_REQUEST', message, details);
  }
  static unauthorized(message = 'Autentikasi diperlukan') {
    return new AppError(401, 'UNAUTHORIZED', message);
  }
  static forbidden(message = 'Akses ditolak') {
    return new AppError(403, 'FORBIDDEN', message);
  }
  static notFound(message = 'Sumber tidak ditemukan') {
    return new AppError(404, 'NOT_FOUND', message);
  }
  static conflict(message = 'Konflik data', details) {
    return new AppError(409, 'CONFLICT', message, details);
  }
  // details: { [field]: string[] }, mis. { title: ['Wajib diisi'] }
  static validation(details, message = 'Validasi gagal') {
    return new AppError(422, 'VALIDATION_ERROR', message, details);
  }
}
