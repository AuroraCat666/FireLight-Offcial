import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { links as linkApi } from '../api';
import Icon from './Icon.jsx';

const COLUMNS = [
  {
    title: '赛事',
    items: [
      { label: '成绩公示', to: '/rankings' },
      { label: '成绩查询', to: '/score-lookup' },
      { label: '勋章墙', to: '/medals' },
      { label: '用户列表', to: '/users' },
    ],
  },
  {
    title: '参与',
    items: [
      { label: '工单中心', to: '/tickets' },
      { label: '站内信', to: '/messages' },
      { label: '个人中心', to: '/profile' },
    ],
  },
  {
    title: '关于',
    items: [
      { label: '隐私政策', to: '/privacy' },
      { label: '服务条款', to: '/terms' },
    ],
  },
];

export default function Footer() {
  const [links, setLinks] = useState([]);

  useEffect(() => {
    linkApi.list().then(({ data }) => setLinks(data.links || [])).catch(() => {});
  }, []);

  return (
    <footer className="relative mt-12 px-4 sm:px-6 pb-8">
      <div className="max-w-6xl mx-auto panel">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 p-7 sm:p-9">
          {/* Brand column */}
          <div className="md:col-span-5">
            <Link to="/" className="inline-flex items-center gap-2.5 group">
              <img
                src="/logo192.png"
                alt="FireLight"
                className="w-10 h-10 rounded-2xl group-hover:scale-105 transition-transform"
              />
              <span className="font-bold text-lg neon-text">FireLight 音游赛事官网</span>
            </Link>
            <p className="mt-4 text-sm text-ink-600 leading-relaxed max-w-sm">
              面向音游社区的线上赛事管理与成绩提交平台。报名、上传、审核、公示全流程线上完成，公平透明。
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="chip"><Icon name="shield" className="w-3.5 h-3.5" />成绩人工审核</span>
              <span className="chip"><Icon name="zap" className="w-3.5 h-3.5" />实时公示</span>
            </div>
          </div>

          {/* Link columns */}
          {COLUMNS.map(col => (
            <div key={col.title} className="md:col-span-2">
              <h4 className="text-xs font-bold tracking-[0.14em] uppercase text-ink-500 mb-3">{col.title}</h4>
              <ul className="space-y-2">
                {col.items.map(item => (
                  <li key={item.label}>
                    <Link
                      to={item.to}
                      className="text-sm text-ink-700 hover:text-accent-deep transition-colors inline-flex items-center gap-1 group"
                    >
                      <span className="w-0 group-hover:w-2 h-px bg-accent-deep transition-all duration-200" />
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* Friend links */}
          <div className="md:col-span-3">
            <h4 className="text-xs font-bold tracking-[0.14em] uppercase text-ink-500 mb-3">友情链接</h4>
            {links.length > 0 ? (
              <ul className="space-y-2">
                {links.map(link => (
                  <li key={link.id}>
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-ink-700 hover:text-accent-deep transition-colors inline-flex items-center gap-1"
                    >
                      <Icon name="external" className="w-3.5 h-3.5 text-ink-400" />
                      {link.name}
                    </a>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-400">暂无友链</p>
            )}
          </div>
        </div>

        <div className="px-7 sm:px-9 py-4 border-t border-white/55 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span className="text-xs text-ink-500">
            © {new Date().getFullYear()} FireLight Rhythm Game Tournament Platform · 保留所有权利
          </span>
          <span className="text-xs text-ink-400">Designed with Aurora Glass</span>
        </div>
      </div>
    </footer>
  );
}
