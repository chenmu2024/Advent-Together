import sharp from 'sharp';await sharp('public/social.svg').png().toFile('public/social.png');
await sharp('public/mark.svg').resize(48,48).png().toFile('public/favicon-48.png');
