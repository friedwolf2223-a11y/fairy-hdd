const fs = require('fs');
const path = require('path');

const wwwDir = path.join(__dirname, '..', 'www');
fs.mkdirSync(wwwDir, { recursive: true });

const files = ['index.html', 'theme.css', 'style.css', 'app.js', 'manifest.json', 'sw.js', '사진1.jpg'];
for (const file of files) {
  const src = path.join(__dirname, '..', file);
  if (fs.existsSync(src)) {
    fs.copyFileSync(src, path.join(wwwDir, file));
    console.log('Copied to www:', file);
  }
}
