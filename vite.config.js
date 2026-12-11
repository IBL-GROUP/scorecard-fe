import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
var BASE = '/scorecard-dashboard/';
/** /scorecard-dashboard (no trailing slash) → /scorecard-dashboard/, keeping the query, as nginx.conf does in production. */
function baseSlashRedirect() {
    var redirect = function (req, res, next) {
        var _a;
        var url = (_a = req.url) !== null && _a !== void 0 ? _a : '';
        var q = url.indexOf('?');
        if ((q < 0 ? url : url.slice(0, q)) === BASE.slice(0, -1)) {
            res.statusCode = 301;
            res.setHeader('Location', BASE + (q < 0 ? '' : url.slice(q)));
            res.end();
            return;
        }
        next();
    };
    return {
        name: 'base-slash-redirect',
        configureServer: function (server) { return void server.middlewares.use(redirect); },
        configurePreviewServer: function (server) { return void server.middlewares.use(redirect); },
    };
}
// https://vitejs.dev/config/
export default defineConfig({
    base: BASE,
    plugins: [baseSlashRedirect(), react()],
    server: {
        port: 5175,
        strictPort: true,
    },
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src'),
        },
    },
});
