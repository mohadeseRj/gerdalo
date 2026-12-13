"use client";

import React from "react";
import type { Blog, BlogCategory, BlogFaqPublic } from "@/types/blog";
import BlogDetailPage from "@/components/website/blog/BlogDetailPage";

interface BlogPostPageClientProps {
  blog: Blog;
  faqs?: BlogFaqPublic[];
  categories?: BlogCategory[];
}

export default function BlogPostPageClient({ blog, faqs = [], categories = [] }: BlogPostPageClientProps) {
  return <BlogDetailPage blog={blog} faqs={faqs} categories={categories} />;
}
