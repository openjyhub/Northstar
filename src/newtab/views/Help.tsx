import { REPO_URL } from '../../lib/config';
import { readsChinese, t } from '../../i18n';

/** Quick start and common questions, shown at the top of Settings → Privacy & help. The long version is docs/guide.md. */
export function Help() {
  const pages = [
    [t('首页', 'Home'), t('一个搜索框同时搜网页、收藏夹、打开的标签页和历史记录；右上角可切换三种布局。', 'One box searches the web, bookmarks, open tabs and history. Switch between three layouts at the top right.')],
    [t('雷达', 'Radar'), t('从你选择的社区、博客和 GitHub 项目获取资讯，按你关注的主题排序。', 'News from the communities, blogs and GitHub projects you choose, ranked by the topics you follow.')],
    [t('收件箱', 'Inbox'), t('你随手存下的网页和最近新加的书签，可以逐条整理。', 'Pages you saved for later and bookmarks you added recently. Go through them one by one.')],
    [t('知识库', 'Library'), t('按文件夹浏览 Chrome 的全部书签，支持批量操作、体检、归档和回收站。', 'All your Chrome bookmarks by folder, with bulk actions, a health check, an archive and a trash.')],
  ];
  const faq = [
    [t('为什么要网站访问权限？', 'Why does Northstar ask for access to websites?'),
      t('Chrome 规定扩展读取网站前必须经你同意。Northstar 只在抓取信息源、检测链接、总结网页、连接 AI 服务或获取搜索联想时才会申请。', 'Chrome requires your permission before an extension can read a site. Northstar asks only to fetch your sources, check links, summarize a page, contact your AI service or get search suggestions.')],
    [t('雷达为什么是空的？', 'Why is Radar empty?'),
      t('可能是还没授权网站访问、没有选择信息源，或没有内容命中你的主题。先在雷达页刷新并授权，再到设置里增加主题或信息源。', 'Site access may be missing, no sources may be selected, or nothing matches your topics. Refresh on the Radar page and allow access, then add topics or sources in Settings.')],
    [t('怎么切换语言？', 'How do I change the language?'),
      t('在「设置 → 常规」最上方选择。默认跟随浏览器语言。', 'Use the first option in Settings → General. By default Northstar follows your browser language.')],
    [t('必须配置 AI 吗？', 'Do I need AI?'),
      t('不需要，其他功能照常可用。想用时在「设置 → AI」选择服务，部分服务会按用量收费。', 'No, everything else works without it. To use it, choose a service in Settings → AI. Some services charge for usage.')],
    [t('怎么恢复 Chrome 原来的新标签页？', 'How do I get the original new tab page back?'),
      t('在 chrome://extensions 停用或移除 Northstar。Chrome 书签不受影响；移除会清空 Northstar 的设置、收件箱和回收站，请先在「设置 → 数据」导出配置，并恢复回收站中需要的书签。', 'Turn off or remove Northstar at chrome://extensions. Your Chrome bookmarks stay. Removing it erases its settings, inbox and trash, so first export the configuration in Settings → Data and restore any bookmarks you need from the trash.')],
  ];
  return (
    <>
      <h4>{t('快速上手', 'Getting started')}</h4>
      <ol>
        <li>{t('打开雷达：在首页开启雷达，并允许访问你选择的信息源网站。', 'Turn on Radar on the home page and allow access to the source sites you chose.')}</li>
        <li>{t('随手收藏：在任意网页点击工具栏的 Northstar 图标，或按 Alt+Shift+S，存入收件箱。', 'On any page, click the Northstar toolbar icon or press Alt+Shift+S to save it to your inbox.')}</li>
        <li>{t('整理书签：在知识库运行体检，找出失效和重复的链接。在这里删除的书签可以从回收站恢复。', 'Run the health check in Library to find dead and duplicate links. Bookmarks you delete there can be restored from the trash.')}</li>
      </ol>
      <h4>{t('各页面的用途', 'What each page does')}</h4>
      <ul>{pages.map(([name, desc]) => <li><b>{name}</b> — {desc}</li>)}</ul>
      <h4>{t('常见问题', 'Common questions')}</h4>
      {faq.map(([q, a]) => <details class="faq"><summary>{q}</summary><p>{a}</p></details>)}
      <p><a class="link" href={`${REPO_URL}/blob/main/docs/${readsChinese() ? 'guide.zh-CN.md' : 'guide.md'}`} target="_blank" rel="noreferrer">{t('完整使用手册（GitHub）', 'Full guide (GitHub)')}</a></p>
    </>
  );
}
