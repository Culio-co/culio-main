"use client";

// Sanity Studio for the Culio blog, served by Next.js at /studio
// (see src/app/studio/[[...tool]]/page.tsx).
import { visionTool } from "@sanity/vision";
import { defineConfig } from "sanity";
import { structureTool } from "sanity/structure";
import { apiVersion, dataset, projectId } from "./src/sanity/env";
import { schemaTypes } from "./src/sanity/schemaTypes";

export default defineConfig({
  name: "culio",
  title: "Culio Blog",
  basePath: "/studio",
  projectId,
  dataset,
  schema: { types: schemaTypes },
  plugins: [
    structureTool({
      structure: S => S.list().title("Blog").items([
        S.documentTypeListItem("post").title("Posts"),
        S.divider(),
        S.documentTypeListItem("author").title("Authors"),
        S.documentTypeListItem("category").title("Categories"),
      ]),
    }),
    // GROQ playground for testing queries; only visible to signed-in project members.
    visionTool({ defaultApiVersion: apiVersion }),
  ],
});
