// Run with Node and sharp after replacing any of the original site images.
import sharp from 'sharp';
import { writeFile } from 'node:fs/promises';

for (const file of ['yamaji-dusk.png', 'footer-pagoda.jpg', 'pagoda_07_middle_layer_realistic.png',
                    'yamaji_wishlist_bg.jpg', 'mountain-print.jpg']) {
  await sharp('public/' + file).webp({ quality: 84 }).toFile('public/' + file.replace(/\.\w+$/, '.webp'));
}

function frame(index) {
  const name = String(index + 1).padStart(3, '0');
  return sharp('public/frames/' + name + '.jpg').webp({ quality: 81 }).toBuffer();
}
await writeFile('public/frames/first.webp', await frame(0));
// Each WebP has its own RIFF length, so no extra index is required.
for (let start = 1; start <= 120; start += 10) {
  const frames = await Promise.all(Array.from({length: 10}, (_, i) => frame(start + i)));
  await writeFile('public/frames/group-' + start + '.bin', Buffer.concat(frames));
}
