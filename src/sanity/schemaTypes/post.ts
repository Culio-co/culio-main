import { defineField, defineType } from "sanity";

export const postType = defineType({
  name: "post",
  title: "Post",
  type: "document",
  groups: [
    { name: "content", title: "Content", default: true },
    { name: "seo", title: "SEO" },
  ],
  fields: [
    defineField({ name: "title", type: "string", group: "content", validation: rule => rule.required().max(180) }),
    defineField({
      name: "slug",
      title: "URL",
      type: "slug",
      group: "content",
      description: "The post's address: culio.co/blog/<url>. Avoid changing it after publishing.",
      options: { source: "title", maxLength: 100 },
      validation: rule => rule.required().custom(value =>
        !value?.current || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.current) || "Use lowercase letters, numbers, and hyphens."),
    }),
    defineField({
      name: "excerpt",
      type: "text",
      rows: 3,
      group: "content",
      description: "A one or two sentence summary shown on the blog page and in search results.",
      validation: rule => rule.required().max(200),
    }),
    defineField({ name: "author", type: "reference", to: [{ type: "author" }], group: "content", validation: rule => rule.required() }),
    defineField({ name: "category", type: "reference", to: [{ type: "category" }], group: "content" }),
    defineField({
      name: "publishedAt",
      title: "Publish date",
      type: "datetime",
      group: "content",
      description: "The post appears on the site once it is published and this date has passed.",
      initialValue: () => new Date().toISOString(),
      validation: rule => rule.required(),
    }),
    defineField({
      name: "mainImage",
      title: "Cover image",
      type: "image",
      group: "content",
      options: { hotspot: true },
      fields: [
        defineField({
          name: "alt",
          title: "Image description",
          type: "string",
          validation: rule => rule.required().max(300),
        }),
      ],
    }),
    defineField({ name: "body", type: "blockContent", group: "content", validation: rule => rule.required() }),
    defineField({
      name: "seo",
      title: "SEO",
      type: "object",
      group: "seo",
      description: "Optional. Falls back to the title and excerpt.",
      fields: [
        defineField({ name: "title", type: "string", validation: rule => rule.max(70).warning("Search engines cut titles after about 60–70 characters.") }),
        defineField({ name: "description", type: "text", rows: 3, validation: rule => rule.max(160).warning("Search engines cut descriptions after about 160 characters.") }),
      ],
    }),
  ],
  orderings: [{ title: "Publish date, newest", name: "publishedAtDesc", by: [{ field: "publishedAt", direction: "desc" }] }],
  preview: {
    select: { title: "title", author: "author.name", media: "mainImage", publishedAt: "publishedAt" },
    prepare({ title, author, media, publishedAt }) {
      const date = publishedAt ? new Date(publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "No date";
      return { title, media, subtitle: [author, date].filter(Boolean).join(" · ") };
    },
  },
});
