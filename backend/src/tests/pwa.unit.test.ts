import fs from 'fs';
import path from 'path';

describe('PWA assets and configuration', () => {
  const frontendRoot = path.resolve(process.cwd(), '../frontend');

  it('has a valid Web App Manifest with standalone display and icons', () => {
    const manifestPath = path.join(frontendRoot, 'public', 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));

    expect(manifest.short_name).toBe('WorkSphere');
    expect(manifest.start_url).toBe('/');
    expect(manifest.display).toBe('standalone');
    expect(Array.isArray(manifest.icons)).toBe(true);
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);

    for (const icon of manifest.icons) {
      const iconPath = path.join(frontendRoot, 'public', icon.src.replace(/^\//, ''));
      expect(fs.existsSync(iconPath)).toBe(true);
    }
  });

  it('has a Service Worker that bypasses API and Socket.IO traffic and links offline fallback', () => {
    const swPath = path.join(frontendRoot, 'public', 'sw.js');
    const offlinePath = path.join(frontendRoot, 'public', 'offline.html');
    const indexPath = path.join(frontendRoot, 'index.html');

    expect(fs.existsSync(swPath)).toBe(true);
    expect(fs.existsSync(offlinePath)).toBe(true);

    const swSource = fs.readFileSync(swPath, 'utf-8');
    expect(swSource).toContain("'/api/'");
    expect(swSource).toContain("'/socket.io/'");
    expect(swSource).toContain("'/offline.html'");
    expect(swSource).toContain('SKIP_WAITING');

    const indexHtml = fs.readFileSync(indexPath, 'utf-8');
    expect(indexHtml).toContain('manifest.webmanifest');
    expect(indexHtml).toContain('theme-color');
  });
});
