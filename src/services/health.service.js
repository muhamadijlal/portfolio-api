export const healthService = {
  status() {
    return { status: 'ok', uptime: Math.round(process.uptime()) };
  },
};
