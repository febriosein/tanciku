// Diisi saat build (lihat vite.config.js): versi dari package.json dan kode commit-nya
/* global __APP_VERSION__, __APP_COMMIT__ */
export const APP_VERSION = typeof __APP_VERSION__ === 'undefined' ? 'dev' : __APP_VERSION__;
export const APP_COMMIT = typeof __APP_COMMIT__ === 'undefined' ? '' : __APP_COMMIT__;
