import { defineQuery } from "next-sanity";

// A post is live once it has a slug and its publish date has arrived, so editors
// can schedule a post by publishing it in Studio with a future date.
const LIVE_POST = `_type == "post" && !(_id in path("drafts.**")) && defined(slug.current) && defined(publishedAt) && publishedAt <= now()`;

const IMAGE_FIELDS = `..., "dimensions": asset->metadata.dimensions{width, height}, "lqip": asset->metadata.lqip`;

const SUMMARY_FIELDS = `
  _id,
  title,
  "slug": slug.current,
  excerpt,
  publishedAt,
  "updatedAt": _updatedAt,
  "category": category->title,
  "author": author->{name, image},
  mainImage{${IMAGE_FIELDS}}
`;

export const POSTS_QUERY = defineQuery(`*[${LIVE_POST}] | order(publishedAt desc) {${SUMMARY_FIELDS}}`);

export const POST_QUERY = defineQuery(`*[${LIVE_POST} && slug.current == $slug][0] {
  ${SUMMARY_FIELDS},
  body[]{..., _type == "image" => {${IMAGE_FIELDS}}},
  "seoTitle": seo.title,
  "seoDescription": seo.description
}`);

export const POST_SLUGS_QUERY = defineQuery(`*[${LIVE_POST}] | order(publishedAt desc) {"slug": slug.current, "updatedAt": _updatedAt}`);
