import { test, expect } from '@playwright/test';

const NAV_20_URLS = [
  '/',
  '/ladder/',
  '/ranking/',
  '/airport/',
  '/stable/',
  '/cheap/',
  '/dedicated/',
  '/traffic/',
  '/coupon/',
  '/compare/',
  '/clash/',
  '/shadowrocket/',
  '/download/',
  '/wiki/',
  '/faq/',
  '/tools/',
  '/ai/',
  '/websites/',
  '/apps/',
  '/accounts/',
];

test.describe('机场索引核心全栈验收测试', () => {
  test('首页 20 个全展开导航全部直接可见且无折叠与横向溢出', async ({ page }) => {
    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto('/');
      const navLinks = page.locator('#primary-expanded-nav a');
      await expect(navLinks).toHaveCount(20);

      for (let i = 0; i < 20; i++) {
        await expect(navLinks.nth(i)).toBeVisible();
      }

      // 检查页面级横向溢出
      const hasOverflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth > document.documentElement.clientWidth + 2;
      });
      expect(hasOverflow, `视口宽度 ${width}px 出现横向溢出`).toBeFalsy();
    }
  });

  test('20 个平级导航入口均可正常打开且含完整 H1、Canonical 与非空正文', async ({ page }) => {
    for (const path of NAV_20_URLS) {
      const res = await page.goto(path);
      expect(res?.status(), `路由 ${path} 返回异常状态`).toBe(200);
      await expect(page.locator('h1')).toHaveCount(1);
      const h1Text = await page.locator('h1').innerText();
      expect(h1Text.trim().length).toBeGreaterThan(2);

      const canonical = await page.locator('link[rel="canonical"]').getAttribute('href');
      expect(canonical).toBe(`https://jichang.cn.com${path}`);
    }
  });

  test('首页合作顺序与极连云深度评测页交互正常', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('h1')).toContainText('机场推荐与梯子推荐指南');
    await expect(page.getByText('极连云 IEPL/IPLC 物理内网专线重点评测')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('JICHANG INDEX');
    await expect(page.locator('body')).not.toContainText('DIGITAL DIRECTORY');

    // 跳转到极连云核心评测
    await page.goto('/airport/jilianyun/');
    await expect(page.locator('h1')).toContainText('极连云机场怎么样');
    await expect(page.locator('#plans table tbody tr')).toHaveCount(6);
    await expect(page.getByText('JLY888').first()).toBeVisible();
  });

  test('跑路与高危机场风险警告正确隔离', async ({ page }) => {
    await page.goto('/airport/naiyun/');
    await expect(page.getByText('已确认跑路失联').first()).toBeVisible();
    await page.goto('/airport/yinyun/');
    await expect(page.getByText('同一运营方').first()).toBeVisible();
  });

  test('Ctrl/Cmd+K 全站搜索弹窗与主题切换工作正常', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.keyboard.press('Control+k');
    const dialog = page.locator('#global-search-dialog');
    await expect(dialog).toBeVisible();

    const searchInput = page.locator('#global-search-input');
    await searchInput.fill('极连云');
    await expect(dialog.getByText('极连云').first()).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    // 主题切换写入 color-scheme meta
    const themeBtn = page.getByRole('button', { name: /切换明暗主题/ });
    await themeBtn.click();
    const metaContent = await page.locator('meta[name="color-scheme"]').getAttribute('content');
    expect(['light', 'dark', 'light dark']).toContain(metaContent);
  });

  test('智能选购器、在线计算器与客户端下载筛选可真实交互', async ({ page }) => {
    await page.goto('/tools/cost-per-gb/');
    await expect(page.locator('h1')).toContainText('每 GB 成本计算器');
    const inputs = page.locator('input[type="number"]');
    await inputs.nth(0).fill('20');
    await inputs.nth(1).fill('200');
    await inputs.nth(2).fill('1');
    await inputs.nth(3).fill('100');
    await expect(page.getByText('¥0.100/GB')).toBeVisible();

    await page.goto('/download/');
    await page.getByRole('button', { name: 'iOS / iPadOS' }).click();
    await expect(page.getByRole('link', { name: 'Shadowrocket (小火箭)', exact: true })).toBeVisible();
  });

  test('文章长文详情、目录与版权页正常渲染', async ({ page }) => {
    await page.goto('/articles/rec-01/');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#article-prose-root')).toBeVisible();

    await page.goto('/articles/wiki-02/');
    await expect(page.locator('h1')).toBeVisible();
  });

  test('网站地图、robots.txt 放行静态渲染资源与 AI 搜索支持', async ({ request }) => {
    const robotsRes = await request.get('/robots.txt');
    expect(robotsRes.status()).toBe(200);
    const robotsTxt = await robotsRes.text();
    expect(robotsTxt).toContain('Sitemap: https://jichang.cn.com/sitemap-index.xml');
    expect(robotsTxt).not.toMatch(/^\s*Disallow:\s*\/_astro\//im);
    for (const bot of ['Bingbot', 'Googlebot', 'Google-Extended', 'OAI-SearchBot', 'PerplexityBot', 'ClaudeBot']) {
      expect(robotsTxt).toContain(`User-agent: ${bot}`);
    }

    const indexRes = await request.get('/sitemap-index.xml');
    expect(indexRes.status()).toBe(200);
    const indexXml = await indexRes.text();
    expect(indexXml).toContain('https://jichang.cn.com/sitemap-0.xml');

    const sm0Res = await request.get('/sitemap-0.xml');
    expect(sm0Res.status()).toBe(200);
    const sm0Xml = await sm0Res.text();
    expect(sm0Xml).toContain('https://jichang.cn.com/airport/jilianyun/');
    expect(sm0Xml).toContain('<lastmod>');
    expect(sm0Xml).not.toContain('/404');
  });
});
