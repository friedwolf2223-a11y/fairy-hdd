const fs = require('fs');
const path = require('path');

// 1. Patch AndroidManifest.xml with exact alarm & notification permissions
const manifestPath = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
if (!fs.existsSync(manifestPath)) {
  console.error('AndroidManifest.xml not found at:', manifestPath);
  process.exit(1);
}

let xml = fs.readFileSync(manifestPath, 'utf8');
const permissions = [
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.SCHEDULE_EXACT_ALARM',
  'android.permission.USE_EXACT_ALARM',
  'android.permission.RECEIVE_BOOT_COMPLETED',
  'android.permission.WAKE_LOCK'
];

let injected = '';
for (const perm of permissions) {
  if (!xml.includes(perm)) {
    injected += `    <uses-permission android:name="${perm}" />\n`;
  }
}

if (injected) {
  xml = xml.replace('<application', `${injected}\n    <application`);
  fs.writeFileSync(manifestPath, xml, 'utf8');
  console.log('Patched AndroidManifest.xml with exact alarm & notification permissions.');
}

// 2. Replace Android launcher icons with 사진1.jpg
const resDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
const candidateIcons = [
  path.join(__dirname, '..', '사진1.jpg'),
  path.join(__dirname, '..', '사진1.png'),
  path.join(__dirname, '..', 'icon.png')
];
const customIcon = candidateIcons.find(p => fs.existsSync(p));

if (customIcon && fs.existsSync(resDir)) {
  console.log('Applying custom app icon from:', path.basename(customIcon));

  // Remove adaptive icon v26 XMLs so Android uses our custom bitmap directly instead of default Capacitor logo
  const anyDpiDir = path.join(resDir, 'mipmap-anydpi-v26');
  if (fs.existsSync(anyDpiDir)) {
    fs.rmSync(anyDpiDir, { recursive: true, force: true });
    console.log('Removed mipmap-anydpi-v26 adaptive XMLs.');
  }

  const densities = ['mipmap-mdpi', 'mipmap-hdpi', 'mipmap-xhdpi', 'mipmap-xxhdpi', 'mipmap-xxxhdpi'];
  for (const d of densities) {
    const dir = path.join(resDir, d);
    fs.mkdirSync(dir, { recursive: true });
    for (const oldFile of fs.readdirSync(dir)) {
      if (oldFile.startsWith('ic_launcher')) {
        fs.unlinkSync(path.join(dir, oldFile));
      }
    }
    fs.copyFileSync(customIcon, path.join(dir, 'ic_launcher.jpg'));
    fs.copyFileSync(customIcon, path.join(dir, 'ic_launcher_round.jpg'));
    fs.copyFileSync(customIcon, path.join(dir, 'ic_launcher_foreground.jpg'));
  }
  console.log('Custom launcher icons written to all mipmap densities.');
} else {
  console.log('Warning: 사진1.jpg not found in repo root; keeping default launcher icon.');
}
