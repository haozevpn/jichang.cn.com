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
    await expect(page.locator('h1')).toContainText('2026-2027 机场推荐与梯子推荐');
    await expect(page.getByText('极连云 IEPL/IPLC 物理内网专线重点评测')).toBeVisible();
    await expect(page.locator('body')).not.toContainText('JICHANG INDEX');
    await expect(page.locator('body')).not.toContainText('DIGITAL DIRECTORY');

    // 跳转到极连云核心评测
    await page.goto('/airport/jilianyun/');
    await expect(page.locator('h1')).toContainText('极连云机场怎么样');
    await expect(page.locator('#plans table tbody tr')).toHaveCount(6);
    await expect(page.getByText('JLY888').first()).toBeVisible();
    const jilianyunHref = await page
      .locator('a[href*="ydto01.jlyvipaff.com"]')
      .first()
      .getAttribute('href');
    expect(jilianyunHref).toBe('https://ydto01.jlyvipaff.com#/?code=3Fwf3Y91');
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
    await expect(page.locator('#compatibility-matrix')).toBeVisible();
    await page.getByRole('button', { name: 'iOS / iPadOS' }).click();
    await expect(page.getByRole('link', { name: 'Shadowrocket (小火箭)', exact: true }).first()).toBeVisible();
  });

  test('文章长文详情、目录与版权页正常渲染', async ({ page }) => {
    await page.goto('/articles/rec-01/');
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('#article-prose-root')).toBeVisible();

    await page.goto('/articles/wiki-02/');
    await expect(page.locator('h1')).toBeVisible();
  });

  test('网站地图、RSS、robots.txt 放行静态渲染资源与 AI 搜索支持', async ({ request }) => {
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

    const rssRes = await request.get('/rss.xml');
    expect(rssRes.status()).toBe(200);
    const rssXml = await rssRes.text();
    expect(rssXml).toContain('<rss version="2.0"');
    expect(rssXml).toContain('https://jichang.cn.com/rss.xml');
  });

  test('16 家机场 Logo 资源可访问且在首页与详情页真实渲染', async ({ page, request }) => {
    const logoPaths = [
      '/images/logos/shunyun.png',
      '/images/logos/huanyuyun.png',
      '/images/logos/jilianyun.jpg',
      '/images/logos/guangnianti.jpg',
      '/images/logos/jisuyunjichang.png',
      '/images/logos/quanqiuyun.png',
      '/images/logos/guangsuyun.jpg',
      '/images/logos/shanhaijichang.png',
      '/images/logos/naiyun.png',
      '/images/logos/yinyun.webp',
      '/images/logos/edgex.jpg',
      '/images/logos/lizione.jpg',
      '/images/logos/shanshuiyun.jpg',
      '/images/logos/kedajiasuqi.jpg',
      '/images/logos/xundavpn.jpg',
      '/images/logos/bianjieyun.jpg',
    ];

    for (const logoPath of logoPaths) {
      const res = await request.get(logoPath);
      expect(res.status(), `Logo 文件 ${logoPath} 无法加载`).toBe(200);
      expect(res.headers()['content-type'] ?? '').toMatch(/^image\//);
    }

    await page.goto('/');
    const homeLogos = page.locator('img[src^="/images/logos/"]');
    const homeCount = await homeLogos.count();
    expect(homeCount).toBeGreaterThanOrEqual(16);

    const heroJilianyunLogo = page.locator('img[src="/images/logos/jilianyun.jpg"]').first();
    await heroJilianyunLogo.scrollIntoViewIfNeeded();
    await expect(heroJilianyunLogo).toBeVisible();
    await expect
      .poll(() => heroJilianyunLogo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
      .toBeTruthy();

    await page.goto('/airport/');
    const directoryLogos = page.locator('img[src^="/images/logos/"]');
    expect(await directoryLogos.count()).toBeGreaterThanOrEqual(16);

    for (const slug of ['jilianyun', 'shunyun', 'shanhaijichang', 'naiyun', 'yinyun']) {
      await page.goto(`/airport/${slug}/`);
      const detailLogo = page.locator('h1').locator('..').locator('..').locator('img[src^="/images/logos/"]').first();
      await expect(detailLogo).toBeVisible();
      await expect
        .poll(() => detailLogo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
        .toBeTruthy();
    }
  });

  test('极连云深度评测页 4 张三网测速图正常加载且支持交互切换与放大预览', async ({ page, request }) => {
    const benchmarkPaths = [
      '/images/benchmarks/jilianyun-gd-unicom-1g.jpg',
      '/images/benchmarks/jilianyun-gx-mobile-2g.jpg',
      '/images/benchmarks/jilianyun-cs-telecom-2g.jpg',
      '/images/benchmarks/jilianyun-zj-unicom-1g.jpg',
    ];

    for (const imgPath of benchmarkPaths) {
      const res = await request.get(imgPath);
      expect(res.status(), `测速图 ${imgPath} 无法加载`).toBe(200);
      expect(res.headers()['content-type'] ?? '').toMatch(/^image\//);
    }

    await page.goto('/airport/jilianyun/');
    await expect(page.getByText('极连云三网多地 SpeedCentre+ 节点测速图谱')).toBeVisible();

    const gxTab = page.getByRole('tab', { name: /广西移动 2Gbps/ });
    await gxTab.scrollIntoViewIfNeeded();
    await gxTab.click();
    await expect(page.getByText('广西移动@2Gbps 测速档案')).toBeVisible();

    const proseImgs = page.locator('#provider-prose-root img[src^="/images/benchmarks/"]');
    await expect(proseImgs).toHaveCount(4);
    for (let i = 0; i < 4; i++) {
      const img = proseImgs.nth(i);
      await img.scrollIntoViewIfNeeded();
      await expect(img).toBeVisible();
      await expect
        .poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0))
        .toBeTruthy();
    }

    // 点击正文第一张测速图打开放大灯箱并按 Esc 关闭
    await proseImgs.first().click();
    const lightbox = page.locator('#provider-img-lightbox');
    await expect(lightbox).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lightbox).not.toBeVisible();
  });

  test('新增 7 折优惠码、llms.txt、2026-2027 标题优化与唯一 BreadcrumbList', async ({ page, request }) => {
    const llmsRes = await request.get('/llms.txt');
    expect(llmsRes.status()).toBe(200);
    const llmsText = await llmsRes.text();
    expect(llmsText).toContain('sd88');
    expect(llmsText).toContain('dly88');
    expect(llmsText).toContain('2026-2027 机场推荐与梯子推荐');

    await page.goto('/coupon/');
    for (const code of ['sd88', 'dly88', 'sx0077', 'hq66', 'll88', 'yjx888', 'JLY888', 'GNT80', 'xk808', 'kl888', 'sujie888', 'kxy80']) {
      await expect(page.getByText(code).first()).toBeVisible();
    }

    await page.goto('/');
    await expect(page.locator('header')).toContainText('2026-2027 机场推荐与梯子评测知识库');
    await expect(page.locator('h1')).toContainText('2026-2027 机场推荐与梯子推荐');
    await expect(page.getByText('六大内容集群专题入口')).toBeVisible();
    await expect(page.getByText('四步科学挑选机场')).toBeVisible();
    const firstRowName = await page.locator('table.data-table tbody tr').first().locator('th').innerText();
    expect(firstRowName).toContain('极连云');
    const faqLdJson = (await page.locator('script[type="application/ld+json"]').allInnerTexts()).join('\n');
    expect(faqLdJson).toContain('FAQPage');
    expect(faqLdJson).toContain('SearchAction');

    await page.goto('/ladder/');
    await expect(page.locator('h1')).toContainText('2026-2027 梯子推荐');

    await page.goto('/ranking/');
    await expect(page.getByRole('button', { name: '站点索引序' })).toHaveCount(0);
    const rankingFirstRow = await page.locator('table.data-table tbody tr').first().locator('th').innerText();
    expect(rankingFirstRow).toContain('极连云');
    const rankingLdScripts = await page.locator('script[type="application/ld+json"]').allInnerTexts();
    const bcCount = rankingLdScripts.filter((s) => s.includes('"BreadcrumbList"')).length;
    expect(bcCount).toBe(1);
    expect(rankingLdScripts.join('\n')).toContain('"Dataset"');

    const res404 = await request.get('/404.html');
    const html404 = await res404.text();
    expect(html404).not.toContain('rel="canonical"');
    expect(html404).toContain('noindex, follow');

    await page.goto('/airport/?q=%E6%9E%81%E8%BF%9E%E4%BA%91');
    await expect(page.locator('#directory-search-input')).toHaveValue('极连云');
  });

  test('鲲鹏加速新版 8 档套餐与对比中心动态机场数量统计真实呈现', async ({ page }) => {
    await page.goto('/airport/kunpengjiasu/');
    await expect(page.locator('h1')).toContainText('鲲鹏加速');
    await expect(page.locator('#plans table tbody tr')).toHaveCount(8);
    await expect(page.getByText('初探北冥(月付)').first()).toBeVisible();
    await expect(page.getByText('吞吐山海').first()).toBeVisible();
    await expect(page.getByText('数字虚拟商品').first()).toBeVisible();

    const regHref = await page
      .locator('a[href*="kunpengjiasu.com"]')
      .first()
      .getAttribute('href');
    expect(regHref).toBe('https://kunpengjiasu.com/#/register?code=DlQpMn0W');

    await page.goto('/compare/');
    await expect(page.getByText('48 家').first()).toBeVisible();
    await expect(page.getByText('202 档').first()).toBeVisible();
    await expect(page.getByText('低预算入门 (鲲鹏/山海/九云/极连云)')).toBeVisible();
    await page.getByRole('button', { name: '低预算入门 (鲲鹏/山海/九云/极连云)' }).click();
    await expect(page.getByRole('cell', { name: '5–8台设备同时在线' }).first()).toBeVisible();

    await page.goto('/');
    await expect(page.getByText('¥5.9 / 年约 ¥5.83').first()).toBeVisible();
    await expect(
      page.getByText('光年梯 → 云镜 → 瞬云机场 → 鲲鹏加速 → 云图机场 → 大佬云 → 闪电鼠')
    ).toBeVisible();
  });

  test('云镜新入库第3位详情页及48家最新排序呈现正确', async ({ page }) => {
    await page.goto('/airport/yunjing/');
    await expect(page.locator('h1')).toContainText('云镜');
    await expect(page.locator('#plans table tbody tr')).toHaveCount(7);
    await expect(page.getByText('Air').first()).toBeVisible();
    await expect(page.getByText('Ultra(年付)').first()).toBeVisible();

    const yunjingHref = await page
      .locator('a[href*="invite.yunjingvip.com"]')
      .first()
      .getAttribute('href');
    expect(yunjingHref).toBe('https://invite.yunjingvip.com/#/register?code=8Jl9a7D4');

    await page.goto('/airport/');
    await expect(page.getByRole('button', { name: '全部收录 (48)' })).toBeVisible();
    const listLinks = await page
      .locator('article a.text-base[href^="/airport/"]')
      .allInnerTexts();
    expect(listLinks).toHaveLength(48);
    expect(listLinks[0]).toContain('极连云');
    expect(listLinks[1]).toContain('光年梯');
    expect(listLinks[2]).toContain('云镜');
    expect(listLinks[3]).toContain('瞬云机场');
    expect(listLinks[4]).toContain('鲲鹏加速');
    expect(listLinks[47]).toContain('花云');
  });
});
