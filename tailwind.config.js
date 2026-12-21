module.exports = {
    content: ['./index.html', './app.js'],
    darkMode: 'class',
    theme: {
        extend: {
            colors: {
                brand: { DEFAULT: '#10b981', dark: '#059669', light: '#34d399' }
            }
        }
    },
    safelist: ['text-yellow-400', 'text-slate-500']
};
