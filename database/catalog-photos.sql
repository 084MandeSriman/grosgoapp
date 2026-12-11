-- Apply after seed.sql. Update only the original seed photo for each matching record.

UPDATE categories SET image = '/uploads/1796903577836-a8d971473efd.png'
WHERE id = 1 AND slug = 'rice' AND image = 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=85';
UPDATE categories SET image = '/uploads/1796903763008-817c8d1a7033.png'
WHERE id = 2 AND slug = 'millets' AND image = 'https://images.unsplash.com/photo-1515543904379-3d757afe72e4?auto=format&fit=crop&w=900&q=85';
UPDATE categories SET image = '/uploads/1796903640350-8954e8cc5ca5.png'
WHERE id = 3 AND slug = 'oil-and-ghee' AND image = 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=900&q=85';
UPDATE categories SET image = '/uploads/1796903792737-8176c2265d8f.png'
WHERE id = 4 AND slug = 'snacks-and-cooldrinks' AND image = 'https://images.unsplash.com/photo-1621939514649-280e2aa2f2c1?auto=format&fit=crop&w=900&q=85';
UPDATE categories SET image = '/uploads/1796903834526-8911df136bc7.png'
WHERE id = 5 AND slug = 'flours' AND image = 'https://images.unsplash.com/photo-1627485937980-221c88ac04f9?auto=format&fit=crop&w=900&q=85';
UPDATE categories SET image = '/uploads/1796903895053-7d9d0345045a.png'
WHERE id = 6 AND slug = 'mix-and-munch' AND image = 'https://images.unsplash.com/photo-1601493700631-2b16ec4b4716?auto=format&fit=crop&w=900&q=85';
UPDATE categories SET image = '/uploads/1796903865071-4861230ec489.png'
WHERE id = 7 AND slug = 'spices' AND image = 'https://images.unsplash.com/photo-1615485500704-8e990f9900f3?auto=format&fit=crop&w=900&q=85';
UPDATE categories SET image = '/uploads/1796904164151-f664a0a0ec3d.png'
WHERE id = 8 AND slug = 'fresh-produce' AND image = 'https://images.unsplash.com/photo-1540420773420-3366772f4999?auto=format&fit=crop&w=900&q=85';
UPDATE categories SET image = '/uploads/1796904145932-8e68e47df8e3.png'
WHERE id = 9 AND slug = 'pantry' AND image = 'https://images.unsplash.com/photo-1587049352851-8d4e89133924?auto=format&fit=crop&w=900&q=85';

UPDATE products SET image = '/uploads/1796898628962-48a263f531f8.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 1 AND name = 'Premium Basmati Rice' AND image = 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796894070547-c232cac5c519.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 2 AND name = 'Whole Green Moong' AND image = 'https://images.unsplash.com/photo-1515543904379-3d757afe72e4?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796898789955-6824ec9d2865.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 3 AND name = 'Cold Pressed Sesame Oil' AND image = 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796898900281-9590b5c51eab.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 4 AND name = 'Crunchy Murukku' AND image = 'https://images.unsplash.com/photo-1621939514649-280e2aa2f2c1?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796898732972-518acdb9a6ee.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 6 AND name = 'Mango & Cashew Mix' AND image = 'https://images.unsplash.com/photo-1601493700631-2b16ec4b4716?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796898559436-c6128d24414f.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 8 AND name = 'Farm Fresh Tomatoes' AND image = 'https://images.unsplash.com/photo-1546094096-0df4bcaaa337?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796898592887-2b6b9e01fc5a.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 11 AND name = 'Ghee' AND image = 'https://images.unsplash.com/photo-1608198093002-ad4e005484df?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796898968257-f90da7b82c91.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 17 AND name = 'Ragi (Finger Millet)' AND image = 'https://images.unsplash.com/photo-1515543904379-3d757afe72e4?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796894741157-5e39c9461134.jpg', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 23 AND name = 'Mango Lassi' AND image = 'https://images.unsplash.com/photo-1621939514649-280e2aa2f2c1?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796894264529-f462749e64bb.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 26 AND name = 'Ragi Flour' AND image = 'https://images.unsplash.com/photo-1627485937980-221c88ac04f9?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796897507747-663d8b2de6d7.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 38 AND name = 'Tamarind Block' AND image = 'https://images.unsplash.com/photo-1587049352851-8d4e89133924?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796897484117-12c7bd1a4cc9.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 39 AND name = 'Thick Poha' AND image = 'https://images.unsplash.com/photo-1587049352851-8d4e89133924?auto=format&fit=crop&w=900&q=85';
UPDATE products SET image = '/uploads/1796897443725-6377d3adcc18.png', art_emoji = NULL, art_from = NULL, art_to = NULL
WHERE id = 40 AND name = 'Vermicelli' AND image = 'https://images.unsplash.com/photo-1587049352851-8d4e89133924?auto=format&fit=crop&w=900&q=85';
