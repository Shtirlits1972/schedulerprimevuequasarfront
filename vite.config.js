import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { quasar, transformAssetUrls } from '@quasar/vite-plugin';

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        vue({
            template: { transformAssetUrls },
        }),
        quasar(),
    ],
    server: {
        port: 54187,
    },
    build: {
        outDir: 'D:/WORK/_2025/SchedulerJqx/SchedulerJqxWebApi/wwwroot',
    },
})
