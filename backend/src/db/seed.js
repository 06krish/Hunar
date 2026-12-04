import { prisma } from './prisma.js';

async function findOrCreate(model, where, data) {
  const existing = await model.findFirst({ where });
  return existing ?? model.create({ data });
}

async function seed() {
  console.log('Seeding Hunar database...');

  const regionsInput = [
    { name: 'Kutch', state: 'Gujarat', centroid_lat: 23.7337, centroid_lng: 69.8597, geojson_code: 'IN-GJ-KUT' },
    { name: 'Varanasi', state: 'Uttar Pradesh', centroid_lat: 25.3176, centroid_lng: 82.9739, geojson_code: 'IN-UP-VNS' },
    { name: 'Jaipur', state: 'Rajasthan', centroid_lat: 26.9124, centroid_lng: 75.7873, geojson_code: 'IN-RJ-JAI' },
    { name: 'Madhubani', state: 'Bihar', centroid_lat: 26.3483, centroid_lng: 86.0712, geojson_code: 'IN-BR-MDB' },
  ];
  const regions = [];
  for (const region of regionsInput) {
    regions.push(await findOrCreate(prisma.regions, { name: region.name }, region));
  }

  const craftsInput = [
    {
      name: 'Ajrakh Block Print',
      slug: 'ajrakh-block-print',
      description: 'Traditional resist-dyed natural indigo and madder block printing.',
      region_id: regions[0].id,
    },
    {
      name: 'Banarasi Handloom',
      slug: 'banarasi-handloom',
      description: 'Fine silk weaving with intricate zari brocade work.',
      region_id: regions[1].id,
    },
    {
      name: 'Blue Pottery',
      slug: 'blue-pottery',
      description: 'Quartz-based glazed ceramic pottery with cobalt and turquoise motifs.',
      region_id: regions[2].id,
    },
    {
      name: 'Madhubani Painting',
      slug: 'madhubani-painting',
      description: 'Traditional Mithila folk art painted with natural pigments.',
      region_id: regions[3].id,
    },
  ];
  const crafts = [];
  for (const craft of craftsInput) {
    crafts.push(await findOrCreate(prisma.crafts, { name: craft.name }, craft));
  }

  const artisanUser = await findOrCreate(
    prisma.users,
    { phone: '+919876543210' },
    {
      phone: '+919876543210',
      email: 'rameshbhai@hunar.test',
      password_hash: null,
      role: 'artisan',
      full_name: 'Rameshbhai Khatri',
      is_active: true,
    },
  );

  await findOrCreate(
    prisma.users,
    { phone: '+919123456789' },
    {
      phone: '+919123456789',
      email: 'ananya@hunar.test',
      password_hash: null,
      role: 'buyer',
      full_name: 'Ananya Sharma',
      is_active: true,
    },
  );

  const adminUser = await findOrCreate(
    prisma.users,
    { phone: '+919000000001' },
    {
      phone: '+919000000001',
      email: 'admin@hunar.test',
      password_hash: null,
      role: 'admin',
      full_name: 'Hunar Admin',
      is_active: true,
    },
  );

  const artisanProfile = await findOrCreate(
    prisma.artisan_profiles,
    { user_id: artisanUser.id },
    {
      user_id: artisanUser.id,
      craft_id: crafts[0].id,
      region_id: regions[0].id,
      display_name: 'Rameshbhai Khatri',
      slug: 'rameshbhai-khatri-kutch',
      village_name: 'Ajrakhpur',
      bio: 'Third-generation natural-dye Ajrakh block printer from Ajrakhpur, Kutch.',
      verification_status: 'verified',
      is_featured: true,
    },
  );

  const existingProducts = await prisma.products.count();
  if (existingProducts === 0) {
    const categories = ['Textiles', 'Apparel', 'Home Decor', 'Wall Art'];
    const sampleProducts = Array.from({ length: 15 }, (_, i) => {
      const craft = crafts[i % crafts.length];
      const region = regions[i % regions.length];
      const price = 850 + i * 150;

      return {
        artisan_id: artisanProfile.id,
        craft_id: craft.id,
        title: `Handcrafted ${craft.name} Piece #${i + 1}`,
        description: `Authentic handmade ${craft.name} created using traditional techniques in ${region.name}, ${region.state}.`,
        category: categories[i % categories.length],
        price_inr: price,
        fair_price_min: price - 150,
        fair_price_max: price + 350,
        underprice_warned: false,
        status: 'published',
        is_ai_generated: false,
        approved_by_id: adminUser.id,
        approved_at: new Date(),
      };
    });

    await prisma.products.createMany({ data: sampleProducts });
    console.log(`Inserted ${sampleProducts.length} products.`);
  } else {
    console.log(`Skipped products (${existingProducts} already exist).`);
  }

  console.log('Seeding complete!');
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
