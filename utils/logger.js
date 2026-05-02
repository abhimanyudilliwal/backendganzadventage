const timestamp = () => new Date().toISOString();

const logInfo = (message, meta = {}) => {
  console.log(`[INFO] ${timestamp()} - ${message}`, Object.keys(meta).length ? meta : '');
};

const logError = (message, meta = {}) => {
  console.error(`[ERROR] ${timestamp()} - ${message}`, Object.keys(meta).length ? meta : '');
};

module.exports = {
  logInfo,
  logError,
};

