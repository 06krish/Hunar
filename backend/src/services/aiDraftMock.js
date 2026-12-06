const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'by', 'for', 'from', 'in', 'into',
  'is', 'it', 'made', 'of', 'on', 'or', 'piece', 'the', 'to', 'using', 'with',
]);

function cleanText(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function tokenize(text) {
  return cleanText(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .map((token) => token.replace(/^-+|-+$/g, ''))
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

function inferCategory({ product, craft }) {
  const existingCategory = cleanText(product?.category);
  if (existingCategory) {
    return existingCategory;
  }

  const combinedText = [
    cleanText(product?.title),
    cleanText(product?.description),
    cleanText(craft?.name),
    cleanText(craft?.description),
  ]
    .join(' ')
    .toLowerCase();

  if (/\b(saree|shawl|stole|dupatta|kurta|apparel|garment|wear)\b/.test(combinedText)) {
    return 'Apparel';
  }
  if (/\b(weave|weaving|silk|cotton|fabric|textile|block print|handloom|brocade|dye)\b/.test(combinedText)) {
    return 'Textiles';
  }
  if (/\b(painting|art|mural|canvas|wall|folk art|mithila|scroll)\b/.test(combinedText)) {
    return 'Wall Art';
  }
  if (/\b(pottery|ceramic|vase|clay|terracotta|decor|lamp|bowl|craft)\b/.test(combinedText)) {
    return 'Home Decor';
  }

  return cleanText(craft?.name) || 'Handcrafted Goods';
}

function buildSuggestedTitle({ product, craft, region, suggestedCategory }) {
  const existingTitle = cleanText(product?.title);
  const craftName = cleanText(craft?.name);
  const regionName = cleanText(region?.name);

  if (existingTitle) {
    const lowerTitle = existingTitle.toLowerCase();
    const hasCraft = craftName && lowerTitle.includes(craftName.toLowerCase());
    const hasRegion = regionName && lowerTitle.includes(regionName.toLowerCase());

    if (!hasCraft && craftName && regionName) {
      return `${craftName} ${existingTitle} from ${regionName}`.slice(0, 255);
    }
    if (!hasRegion && regionName) {
      return `${existingTitle} — ${regionName} Artisan Edition`.slice(0, 255);
    }
    if (!/^handcrafted\b/i.test(existingTitle)) {
      return `Handcrafted ${existingTitle}`.slice(0, 255);
    }
    return existingTitle.slice(0, 255);
  }

  const parts = ['Handcrafted'];
  if (craftName) parts.push(craftName);
  if (suggestedCategory && (!craftName || !suggestedCategory.toLowerCase().includes(craftName.toLowerCase()))) {
    parts.push(suggestedCategory);
  }
  if (regionName) {
    parts.push(`from ${regionName}`);
  }

  return parts.join(' ').slice(0, 255);
}

function buildSuggestedDescription({ product, craft, region, artisanProfile, suggestedCategory, imageCount }) {
  const sentences = [];
  const craftName = cleanText(craft?.name);
  const craftDesc = cleanText(craft?.description);
  const regionName = cleanText(region?.name);
  const stateName = cleanText(region?.state);
  const artisanName = cleanText(artisanProfile?.display_name);
  const villageName = cleanText(artisanProfile?.village_name);
  const existingDesc = cleanText(product?.description);
  const titleText = cleanText(product?.title);

  const originParts = [villageName, regionName, stateName].filter(Boolean);
  const originText = originParts.join(', ');

  if (artisanName && craftName && originText) {
    sentences.push(
      `Authentic ${craftName} creation handmade by ${artisanName} in ${originText}.`,
    );
  } else if (craftName && originText) {
    sentences.push(
      `Authentic ${craftName} piece crafted using heritage techniques from ${originText}.`,
    );
  } else if (titleText) {
    sentences.push(
      `Handcrafted ${titleText} made with traditional Indian artisan skill.`,
    );
  } else {
    sentences.push(
      `Handcrafted ${suggestedCategory.toLowerCase()} piece made using traditional artisan techniques.`,
    );
  }

  if (craftDesc) {
    sentences.push(craftDesc.endsWith('.') ? craftDesc : `${craftDesc}.`);
  }

  if (existingDesc && existingDesc.toLowerCase() !== craftDesc.toLowerCase()) {
    sentences.push(existingDesc.endsWith('.') ? existingDesc : `${existingDesc}.`);
  }

  if (product?.price_inr != null) {
    sentences.push(
      `Priced directly from the maker at INR ${Number(product.price_inr).toFixed(2)} under ${suggestedCategory}.`,
    );
  } else {
    sentences.push(`Categorized under ${suggestedCategory} with direct-from-artisan provenance.`);
  }

  if (imageCount > 0) {
    sentences.push(`Includes ${imageCount} verified product ${imageCount === 1 ? 'photograph' : 'photographs'}.`);
  }

  return sentences.join(' ');
}

function buildSuggestedTags({ product, craft, region, artisanProfile, suggestedCategory, existingTags }) {
  const tagSet = new Set();

  const addTag = (raw) => {
    const normalized = cleanText(raw)
      .toLowerCase()
      .replace(/[^a-z0-9-\s]/g, '')
      .replace(/\s+/g, '-')
      .slice(0, 100);
    if (normalized && normalized.length >= 2) {
      tagSet.add(normalized);
    }
  };

  for (const tag of existingTags || []) {
    addTag(tag);
  }

  if (craft?.slug) addTag(craft.slug);
  if (craft?.name) addTag(craft.name);
  if (suggestedCategory) addTag(suggestedCategory);
  if (region?.name) addTag(region.name);
  if (region?.state) addTag(region.state);
  if (artisanProfile?.village_name) addTag(artisanProfile.village_name);

  for (const token of tokenize(product?.title)) {
    addTag(token);
  }
  for (const token of tokenize(craft?.description)) {
    if (tagSet.size >= 8) break;
    addTag(token);
  }

  addTag('handmade');

  return Array.from(tagSet).slice(0, 8);
}

/**
 * Generates dynamic mock AI listing suggestions using database product, craft,
 * region, artisan, and tag context. Never mutates or publishes database records.
 */
export function generateAiDraft({
  product,
  craft = null,
  region = null,
  artisanProfile = null,
  existingTags = [],
  imageCount = 0,
}) {
  const suggestedCategory = inferCategory({ product, craft });
  const title = buildSuggestedTitle({
    product,
    craft,
    region,
    suggestedCategory,
  });
  const description = buildSuggestedDescription({
    product,
    craft,
    region,
    artisanProfile,
    suggestedCategory,
    imageCount,
  });
  const tags = buildSuggestedTags({
    product,
    craft,
    region,
    artisanProfile,
    suggestedCategory,
    existingTags,
  });

  return {
    title,
    description,
    category: suggestedCategory,
    tags,
  };
}
