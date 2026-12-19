import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const articlesCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/articles' }),
  schema: z.object({
    id: z.string(),
    title: z.string(),
    description: z.string(),
    cluster: z.enum([
      'recommendations', // 机场推荐与梯子推荐 (30)
      'reviews',         // 机场品牌深度评测及套餐对比 (30)
      'clients',         // 客户端教程及下载 (30)
      'wiki',            // 机场线路及协议百科 (20)
      'faq',             // 机场常见问题及长尾词 (25)
      'digital-life',    // AI工具及海外数字资源 (15)
    ]),
    primaryKeyword: z.string(),
    secondaryKeywords: z.array(z.string()).default([]),
    searchIntent: z.enum(['informational', 'commercial', 'transactional', 'navigational']).default('informational'),
    directAnswer: z.string(),
    applicableConditions: z.string().optional(),
    relatedProviders: z.array(z.string()).default([]),
    relatedClients: z.array(z.string()).default([]),
    relatedTools: z.array(z.string()).default([]),
    sources: z.array(
      z.object({
        label: z.string(),
        url: z.string().optional(),
        note: z.string().optional(),
      })
    ).default([]),
    publishedAt: z.string(),
    updatedAt: z.string(),
    isSubstantiveUpdate: z.boolean().default(false),
    featured: z.boolean().default(false),
    draft: z.boolean().default(false),
    canonicalPath: z.string().optional(),
    faqItems: z.array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    ).default([]),
  }),
});

const providersCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/providers' }),
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    title: z.string(),
    description: z.string(),
    summaryVerdict: z.string(),
    isCoreReview: z.boolean().default(false),
    pros: z.array(z.string()).default([]),
    cons: z.array(z.string()).default([]),
    buyingAdvice: z.string(),
    targetAudience: z.array(z.string()).default([]),
    verifiedAt: z.string(),
    updateLogs: z.array(
      z.object({
        date: z.string(),
        note: z.string(),
      })
    ).default([]),
    faqItems: z.array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    ).default([]),
  }),
});

const clientsCollection = defineCollection({
  loader: glob({ pattern: '**/*.{md,mdx}', base: './src/content/clients' }),
  schema: z.object({
    slug: z.string(),
    name: z.string(),
    title: z.string(),
    description: z.string(),
    verifiedAt: z.string(),
    installSteps: z.array(z.string()).default([]),
    faqItems: z.array(
      z.object({
        question: z.string(),
        answer: z.string(),
      })
    ).default([]),
  }),
});

export const collections = {
  articles: articlesCollection,
  providers: providersCollection,
  clients: clientsCollection,
};
